from flask import Flask, request, jsonify, render_template
from flask_cors import CORS
import jieba
import jieba.posseg as pseg
from sklearn.feature_extraction.text import TfidfVectorizer
import matplotlib.pyplot as plt
import platform
import io
import base64
from collections import Counter
from bs4 import BeautifulSoup
import random
from urllib.parse import quote
import requests
import json
import spacy
import os

system_type = platform.system()

if system_type == 'Windows':
    plt.rcParams['font.sans-serif'] = ['Microsoft JhengHei']  # 微軟正黑體
elif system_type == 'Darwin':  # macOS 系統
    plt.rcParams['font.sans-serif'] = ['PingFang TC', 'Heiti TC', 'Hiragino Sans TC']
else:
    plt.rcParams['font.sans-serif'] = ['Noto Sans CJK TC', 'Noto Sans CJK JP', 'DejaVu Sans']
# 防止負號 '-' 顯示成方塊
plt.rcParams['axes.unicode_minus'] = False


# 載入詞典
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
dict_path = os.path.join(BASE_DIR, 'jieba-tw', 'TE.json')
with open(dict_path, 'r', encoding='utf-8') as f:
    cn_en_dict = json.load(f)
userdict_path = os.path.join(BASE_DIR, 'jieba-tw', 'dict.txt.big')
jieba.load_userdict(userdict_path)

# 載入 spaCy 英文模型
nlp = spacy.load("en_core_web_sm")

app = Flask(__name__)
CORS(app)

CHAT_API_URL = os.getenv(
    "CHAT_API_URL",
    "http://140.133.74.247:1234/v1/chat/completions"
)

def build_fallback_note(payload):
    messages = payload.get("messages") or []
    prompt = next(
        (str(item.get("content", "")).strip() for item in reversed(messages)
         if item.get("role") == "user" and item.get("content")),
        "未命名主題"
    )
    prompt = prompt[:500]
    return {
        "choices": [{
            "message": {
                "role": "assistant",
                "content": (
                    f"主題：{prompt}\n"
                    "重點整理：\n"
                    f"• 核心內容：{prompt}\n"
                    "• 補充說明：可在此加入細節、資料與例子。\n"
                    "• 後續行動：整理下一步或待辦事項。"
                )
            }
        }],
        "fallback": True
    }

# 設置請求頭
headers = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36"
}

# 網站配置
site_configs = {
    "medium": {
        "name": "Medium",
        "url_template": "https://medium.com/search?q={}",
        "parse_function": lambda html: (
            (soup := BeautifulSoup(html, "html.parser")).find("h2") and
            soup.find("h2").text.strip() or
            "No results found"
        )
    },
    "aws": {
        "name": "AWS",
        "url_template": "https://aws.amazon.com/tw/search/?searchQuery={}",
        "parse_function": lambda html: (
            (soup := BeautifulSoup(html, "html.parser")).find("h1") and
            soup.find("h1").text.strip() or
            "No results found"
        )
    }
}

# 擴展停用詞列表，加入「於」等無意義詞彙
stopwords = [
    "可以", "應該", "是", "的", "在", "了", "與", "和", "為", "用於", "領域", 
    "基礎", "技術", "我們", "快速", "一個", "什麼", "怎麼", "如何", "以及", 
    "因為", "所以", "但是", "如果", "這", "那", "個", "都", "有", "沒有", 
    "很多", "一些", "所有", "其他", "例如", "包括", "可能", "還是", "就是",
    "於", "對", "從", "到", "由", "當", "或", "並", "則", "之", "其", "每", 
    "會", "很", "更", "最", "才", "卻", "也", "又", "再", "過", "得", "被", "讓",
    "使", "所", "著", "於是", "因此", "雖然", "儘管", "即使",
    "不過", "然而", "同時", "此外", "而且", "另外", "還有", "這些", "那些",
    "這樣", "那樣", "這些", "那些", "這個", "那個", "這種", "那種", "這裡", "那裡",
    "這樣的", "那樣的", "這些的", "那些的", "這個的", "那個的", "這種的", "那種的", "後",
    "前", "中", "上", "下", "左", "右", "內", "外", "前面", "後面", "裡面", "外面",
    "上面", "下面", "左邊", "右邊", "之間", "之後", "之前", "之上", "之下", "之內", "之外",
]

def replace_english_with_chinese(text):
    text = text.lower()
    for phrase, chinese in cn_en_dict.items():
        text = text.replace(phrase.lower(), chinese)
    return text

def fix_iot_keywords(keywords):
    # 修正「聯網」為「物聯網」
    return [word.replace("聯網", "物聯網") if "聯網" in word else word for word in keywords]

def fix_wisdom_keywords(keywords):
    # 修正「智慧」為「人工智慧」，避免單獨出現
    return [word.replace("智慧", "人工智慧") if word == "智慧" else word for word in keywords]

def extract_keywords_with_jieba_tfidf(text, top_n_search=4, top_n_chart=6):
    # 加入特定詞彙
    jieba.add_word("人工智慧")
    jieba.add_word("物聯網")
    jieba.add_word("統計學")

    # 處理中英文對應
    processed_text = replace_english_with_chinese(text)

    # 使用詞性標記分詞，只保留專有名詞（nr, ns, nt, nz）
    words = pseg.cut(processed_text)
    proper_noun_tags = ['nr', 'ns', 'nt', 'nz']  # 只保留專有名詞
    filtered_words = [word for word, flag in words if flag in proper_noun_tags and word not in stopwords]

    # 檢查是否提取到足夠的專有名詞，若不足則放寬條件
    if len(filtered_words) < top_n_chart:
        print("提取的專有名詞不足，放寬條件到普通名詞...")
        words = pseg.cut(processed_text)
        noun_tags = ['n', 'nr', 'ns', 'nt', 'nz']  # 放寬到所有名詞
        filtered_words = [word for word, flag in words if flag in noun_tags and word not in stopwords]

    # 將分詞結果轉為 TF-IDF 可處理的格式
    segmented_text = " ".join(filtered_words)

    # 使用 TF-IDF 計算關鍵字
    # 每次只分析一份筆記；max_df 必須為 1.0，否則單一文件必定觸發例外。
    vectorizer = TfidfVectorizer(min_df=1, max_df=1.0)
    try:
        tfidf_matrix = vectorizer.fit_transform([segmented_text])
        feature_names = vectorizer.get_feature_names_out()
        tfidf_scores = tfidf_matrix.toarray()[0]

        tfidf_pairs = [(feature_names[i], tfidf_scores[i]) for i in range(len(feature_names))]
        sorted_tfidf = sorted(tfidf_pairs, key=lambda x: x[1], reverse=True)

        # 計算詞頻
        word_counts = Counter(filtered_words)

        # 提取關鍵字
        keywords_search = [word for word, _ in sorted_tfidf[:top_n_search]]
        keywords_chart = [word for word, _ in sorted_tfidf[:top_n_chart]]
        word_freqs_chart = [(word, word_counts[word]) for word, _ in sorted_tfidf[:top_n_chart]]

        # 修正「聯網」為「物聯網」
        keywords_search = fix_iot_keywords(keywords_search)
        keywords_chart = fix_iot_keywords(keywords_chart)
        word_freqs_chart = [(fix_iot_keywords([word])[0], freq) for word, freq in word_freqs_chart]

        # 修正「智慧」為「人工智慧」
        keywords_search = fix_wisdom_keywords(keywords_search)
        keywords_chart = fix_wisdom_keywords(keywords_chart)
        word_freqs_chart = [(fix_wisdom_keywords([word])[0], freq) for word, freq in word_freqs_chart]

        return keywords_search, keywords_chart, word_freqs_chart
    except ValueError as e:
        print(f"TF-IDF 計算失敗：{e}")
        # 若 TF-IDF 失敗，則直接根據詞頻排序
        word_counts = Counter(filtered_words)
        most_common = word_counts.most_common(top_n_chart)
        keywords_search = [word for word, _ in most_common[:top_n_search]]
        keywords_chart = [word for word, _ in most_common[:top_n_chart]]
        word_freqs_chart = most_common[:top_n_chart]

        # 修正「聯網」為「物聯網」
        keywords_search = fix_iot_keywords(keywords_search)
        keywords_chart = fix_iot_keywords(keywords_chart)
        word_freqs_chart = [(fix_iot_keywords([word])[0], freq) for word, freq in word_freqs_chart]

        # 修正「智慧」為「人工智慧」
        keywords_search = fix_wisdom_keywords(keywords_search)
        keywords_chart = fix_wisdom_keywords(keywords_chart)
        word_freqs_chart = [(fix_wisdom_keywords([word])[0], freq) for word, freq in word_freqs_chart]

        return keywords_search, keywords_chart, word_freqs_chart

def generate_bar_chart(word_freqs):
    freq_words, freqs = zip(*word_freqs)
    plt.figure(figsize=(8, 6))
    plt.bar(freq_words, freqs, color='#4a90e2')
    plt.title('筆記重點字', fontsize=14)
    plt.xticks(rotation=0, fontsize=16)
    plt.tight_layout()

    img = io.BytesIO()
    plt.savefig(img, format='png')
    img.seek(0)
    chart_url = base64.b64encode(img.getvalue()).decode()
    plt.close()
    return f"data:image/png;base64,{chart_url}"

def search_keywords(keywords, site_config):
    # 前端只需要搜尋網址，不需要先由伺服器抓取搜尋頁面。
    # 省略預抓可避免 Medium 的 403，也能大幅縮短回應時間。
    return [
        (site_config["url_template"].format(quote(keyword)), site_config["name"])
        for keyword in keywords
    ]

def search_keywords_random(keywords):
    search_results = []
    for keyword in keywords:
        site_name = random.choice(list(site_configs.keys()))
        site_config = site_configs[site_name]
        results = search_keywords([keyword], site_config)
        search_results.extend(results)
    return search_results

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api', methods=['POST'])
def api():
    data = request.get_json(silent=True) or {}
    content = data.get('content', '')

    # 解析 HTML 內容
    soup = BeautifulSoup(content, "html.parser")
    text = soup.get_text(" ", strip=True)
    if not text:
        return jsonify({
            "status": "error",
            "message": "請先輸入一些筆記內容，再搜尋相關資訊。"
        }), 400

    # 提取關鍵字
    keywords_search, keywords_chart, word_freqs_chart = extract_keywords_with_jieba_tfidf(text, top_n_search=4, top_n_chart=6)
    print("搜尋用的關鍵字：", keywords_search)
    print("長條圖用的關鍵字：", keywords_chart)

    # 生成長條圖
    chart_url = generate_bar_chart(word_freqs_chart)

    # 進行關鍵字搜尋
    results = search_keywords_random(keywords_search)
    search_results = [result[0] for result in results]
    print("搜尋結果的網址：", search_results)

    return jsonify({
        "status": "success",
        "message": "Content processed!",
        "keywords_search": keywords_search,
        "keywords_chart": keywords_chart,
        "word_frequencies": word_freqs_chart,
        "chart_url": chart_url,
        "search_results": search_results
    })

@app.route('/chat', methods=['POST'])
def chat():
    """由伺服器轉送生成筆記請求，避免瀏覽器的 HTTPS mixed-content 限制。"""
    payload = request.get_json(silent=True) or {}
    if not payload.get("messages"):
        return jsonify({"status": "error", "message": "缺少生成內容"}), 400

    try:
        response = requests.post(CHAT_API_URL, json=payload, timeout=(4, 12))
        response.raise_for_status()
        return jsonify(response.json())
    except requests.exceptions.Timeout:
        app.logger.warning("Chat API timed out; using local fallback")
        return jsonify(build_fallback_note(payload))
    except requests.exceptions.RequestException as exc:
        app.logger.error("Chat API request failed: %s", exc)
        return jsonify(build_fallback_note(payload))
    except ValueError:
        return jsonify({"status": "error", "message": "生成服務回傳格式錯誤"}), 502

if __name__ == '__main__':
    debug = os.getenv('FLASK_DEBUG', '').lower() in ('1', 'true', 'yes')
    app.run(host='0.0.0.0', debug=debug, port=5001)
