// Keyword analysis, run in the browser with jieba.
const STOPWORDS = new Set(`可以 應該 是 的 在 了 與 和 為 用於 領域 基礎 技術 我們 快速 一個 什麼 怎麼 如何 以及 因為 所以 但是 如果 這 那 個 都 有 沒有
很多 一些 所有 其他 例如 包括 可能 還是 就是 於 對 從 到 由 當 或 並 則 之 其 每 會 很 更 最 才 卻 也 又 再 過 得 被 讓 使 所 著 於是 因此 雖然 儘管 即使
不過 然而 同時 此外 而且 另外 還有 這些 那些 這樣 那樣 這個 那個 這種 那種 這裡 那裡 後 前 中 上 下 左 右 內 外 前面 後面 裡面 外面 上面 下面 左邊 右邊
之間 之後 之前 之上 之下 之內 之外`.split(/\s+/));
const NAMES = new Set(['nr', 'ns', 'nt', 'nz']);
const SITES = [
  (word) => `https://medium.com/search?q=${encodeURIComponent(word)}`,
  (word) => `https://aws.amazon.com/tw/search/?searchQuery=${encodeURIComponent(word)}`,
];

let loading;
function load() {
  loading ??= (async () => {
    const [jieba, dictionary, terms] = await Promise.all([
      import('/vendor/jieba/jieba_rs_wasm.js'),
      fetch('/data/dict-tw.txt').then((r) => r.text()),
      fetch('/data/terms.json').then((r) => r.json()),
    ]);
    await jieba.default();
    jieba.with_dict(dictionary);
    // Longest first, so "machine learning" is replaced before "learning".
    const english = Object.entries(terms)
      .sort(([a], [b]) => b.length - a.length)
      .map(([from, to]) => [new RegExp(`(?<![a-z])${from.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z])`, 'g'), to]);
    // Technical terms always count as names, whatever tag the dictionary gives them.
    const known = new Set([...Object.values(terms), '人工智慧', '物聯網', '統計學'].filter((word) => /^[\u4e00-\u9fff]{2,}$/.test(word)));
    for (const word of known) jieba.add_word(word, 100000, 'nz');
    return { jieba, english, known };
  })().catch((error) => {
    loading = undefined; // let the next click try again
    throw error;
  });
  return loading;
}

function toText(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('#chartsData, script, style').forEach((node) => node.remove());
  doc.querySelectorAll('div, p, br, li, td, h1, h2, h3').forEach((node) => node.append(' '));
  return doc.body.textContent.replace(/\s+/g, ' ').trim();
}

function barChart(frequencies) {
  const canvas = document.createElement('canvas');
  canvas.width = 800;
  canvas.height = 500;
  const chart = new Chart(canvas, {
    type: 'bar',
    data: {
      labels: frequencies.map(([word]) => word),
      datasets: [{ data: frequencies.map(([, count]) => count), backgroundColor: '#4a90e2' }],
    },
    options: {
      animation: false,
      responsive: false,
      plugins: { legend: { display: false }, title: { display: true, text: '筆記重點字', font: { size: 22 } } },
      scales: { x: { ticks: { font: { size: 18 } } }, y: { beginAtZero: true, ticks: { precision: 0, font: { size: 14 } } } },
    },
  });
  const url = chart.toBase64Image();
  chart.destroy();
  return url;
}

window.analyzeNote = async function analyzeNote(html) {
  const text = toText(html);
  if (!text) throw new Error('請先輸入一些筆記內容，再搜尋相關資訊。');
  const { jieba, english, known } = await load();

  let translated = text.toLowerCase();
  for (const [pattern, chinese] of english) translated = translated.replace(pattern, chinese);

  const words = jieba.tag(translated, true)
    .filter(({ word }) => word.trim().length > 1 && !STOPWORDS.has(word) && !/^[\d\W_]+$/.test(word.replace(/[\u4e00-\u9fff]/g, 'x')));
  let chosen = words.filter(({ word, tag }) => known.has(word) || NAMES.has(tag));
  if (new Set(chosen.map(({ word }) => word)).size < 6) {
    chosen = words.filter(({ word, tag }) => known.has(word) || tag.startsWith('n') || tag === 'eng' || tag === 'vn');
  }
  const counts = new Map();
  for (const { word } of chosen) counts.set(word, (counts.get(word) ?? 0) + 1);
  const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 6);
  if (!top.length) throw new Error('找不到足夠的關鍵字，多寫一點內容再試試。');

  const keywords = top.slice(0, 4).map(([word]) => word);
  return {
    status: 'success',
    keywords_search: keywords,
    search_results: keywords.map((word) => SITES[Math.floor(Math.random() * SITES.length)](word)),
    word_frequencies: top,
    get chart_url() { return barChart(top); },
  };
};
