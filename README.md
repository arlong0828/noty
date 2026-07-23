# Noty

Noty 是一個以 PHP、MySQL 與原生 JavaScript 製作的網頁筆記系統，支援帳號註冊、筆記本分類、收藏、垃圾桶、分享，以及由 Flask 提供的中英文關鍵字分析與圖表。

## 使用 Docker 啟動（建議）

確認已安裝 Docker 與 Docker Compose 後，在專案根目錄執行：

```bash
docker compose up --build
```

第一次啟動會建置 PHP 與 Flask 映像、下載 MySQL，並透過 `docker/mysql/init.sql` 自動建立資料表。完成後開啟：

- Noty 網站：<http://localhost:8080>
- Flask 文字分析 API：<http://localhost:5001/api>
- MySQL：`localhost:3306`

以背景模式啟動及查看狀態：

```bash
docker compose up --build -d
docker compose ps
docker compose logs -f
```

停止服務（保留資料庫內容）：

```bash
docker compose down
```

若要連同 MySQL 資料卷一起刪除並重新初始化，才使用：

```bash
docker compose down -v
```

注意：`compose.yaml` 內的密碼只適合本機開發；部署前請改用安全密碼或 Docker secrets。

## 專案組成

- 網頁與 REST API：PHP 8 + MySQL
- 前端：HTML、CSS、JavaScript
- 文字分析 API：Python、Flask、jieba、spaCy、scikit-learn、Matplotlib
- 即時協作伺服器：Node.js + Socket.IO（目前前端相關程式碼已註解，非基本功能必需）

## 系統需求

- PHP 8.0 以上，並啟用 `pdo_mysql`
- MySQL 8.0 或 MariaDB 10.5 以上
- Python 3.10 以上
- Node.js 18 以上（只有啟用 Socket.IO 時需要）

Ubuntu / Debian 可先安裝 PHP 與 MySQL：

```bash
sudo apt update
sudo apt install php php-mysql mysql-server python3-venv
```

## 1. 建立資料庫

登入 MySQL：

```bash
sudo mysql
```

執行以下 SQL。這是依照目前 PHP API 所使用的資料表與欄位整理出的最小可用結構：

```sql
CREATE DATABASE noty_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE noty_db;

CREATE TABLE users (
    u_mail VARCHAR(255) PRIMARY KEY,
    password VARCHAR(255) NOT NULL,
    create_at DATETIME NOT NULL
);

CREATE TABLE set_type (
    set_type_id VARCHAR(50) PRIMARY KEY,
    set_type_name VARCHAR(100) NOT NULL
);

INSERT INTO set_type (set_type_id, set_type_name) VALUES
    ('work', '工作'),
    ('study', '學習'),
    ('life', '生活');

CREATE TABLE note_books (
    nb_id VARCHAR(255) PRIMARY KEY,
    nb_name VARCHAR(255) NOT NULL,
    create_by VARCHAR(255) NOT NULL,
    create_time DATETIME NOT NULL,
    set_type_id VARCHAR(50) NULL,
    color VARCHAR(32) NULL,
    auto_type_name VARCHAR(100) NULL,
    last_update_time DATETIME NOT NULL,
    isdelete TINYINT(1) NOT NULL DEFAULT 0,
    INDEX idx_notebooks_owner (create_by),
    CONSTRAINT fk_notebooks_user FOREIGN KEY (create_by) REFERENCES users (u_mail)
        ON DELETE CASCADE
);

CREATE TABLE notes (
    note_id VARCHAR(255) PRIMARY KEY,
    note_name VARCHAR(255) NOT NULL,
    content LONGTEXT NOT NULL,
    create_by VARCHAR(255) NOT NULL,
    book_id VARCHAR(255) NULL,
    create_time DATETIME NOT NULL,
    last_update_time DATETIME NOT NULL,
    isdelete TINYINT(1) NOT NULL DEFAULT 0,
    myfavorite TINYINT(1) NOT NULL DEFAULT 0,
    INDEX idx_notes_owner (create_by),
    INDEX idx_notes_book (book_id),
    CONSTRAINT fk_notes_user FOREIGN KEY (create_by) REFERENCES users (u_mail)
        ON DELETE CASCADE,
    CONSTRAINT fk_notes_book FOREIGN KEY (book_id) REFERENCES note_books (nb_id)
        ON DELETE SET NULL
);

CREATE TABLE favorites (
    fav_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    u_mail VARCHAR(255) NOT NULL,
    item_type ENUM('note', 'notebook') NOT NULL,
    item_id VARCHAR(255) NOT NULL,
    create_time DATETIME NOT NULL,
    UNIQUE KEY uq_favorite (u_mail, item_type, item_id),
    CONSTRAINT fk_favorites_user FOREIGN KEY (u_mail) REFERENCES users (u_mail)
        ON DELETE CASCADE
);

CREATE TABLE trash_bin (
    tb_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    item_type ENUM('note', 'notebook') NOT NULL,
    item_id VARCHAR(255) NOT NULL,
    item_name VARCHAR(255) NOT NULL,
    deleted_by VARCHAR(255) NOT NULL,
    deleted_time DATETIME NOT NULL,
    book_id VARCHAR(255) NULL,
    set_type_id VARCHAR(50) NULL,
    INDEX idx_trash_owner (deleted_by)
);

CREATE TABLE shares (
    token CHAR(32) PRIMARY KEY,
    item_type ENUM('note', 'notebook') NOT NULL,
    item_id VARCHAR(255) NOT NULL,
    created_by VARCHAR(255) NOT NULL,
    expires_at DATETIME NULL,
    INDEX idx_shares_item (item_type, item_id)
);

CREATE TABLE collaborators (
    item_type ENUM('note', 'notebook') NOT NULL,
    item_id VARCHAR(255) NOT NULL,
    u_mail VARCHAR(255) NOT NULL,
    role VARCHAR(30) NOT NULL DEFAULT 'editor',
    PRIMARY KEY (item_type, item_id, u_mail),
    CONSTRAINT fk_collaborators_user FOREIGN KEY (u_mail) REFERENCES users (u_mail)
        ON DELETE CASCADE
);
```

接著檢查 [`php/config.php`](php/config.php)，把連線資料改成你的 MySQL 設定：

```php
$host = 'localhost';
$dbname = 'noty_db';
$username = 'root';
$password = '';
```

正式環境不應使用空密碼或把密碼提交到 Git；建議改由環境變數提供。

## 2. 啟動 PHP 網站

在專案根目錄執行：

```bash
php -S 127.0.0.1:8080 -t .
```

瀏覽器開啟 <http://127.0.0.1:8080/>，再由首頁進入註冊或登入頁面。請勿直接雙擊 HTML 檔案，以免 PHP API 無法運作。

若看到 `could not find driver`，代表 PHP 尚未啟用 `pdo_mysql`；Ubuntu / Debian 可安裝 `php-mysql` 後重啟服務。

## 3. 啟動文字分析 API

另開一個終端機，在專案根目錄建立虛擬環境並安裝依賴：

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install Flask flask-cors jieba scikit-learn matplotlib beautifulsoup4 requests spacy
python -m spacy download en_core_web_sm
python app.py
```

API 會啟動在 <http://127.0.0.1:5001/api>。`edit-note.html` 與 `js/edit-note.js` 已固定使用這個連接埠，因此 PHP 網站與 Flask API 需同時運行，文字分析功能才可使用。

可以用以下指令測試：

```bash
curl -X POST http://127.0.0.1:5001/api \
  -H 'Content-Type: application/json' \
  -d '{"content":"人工智慧與物聯網是現代軟體系統的重要技術。"}'
```

此 API 會連線至 Medium 或 AWS 搜尋關鍵字；離線時圖表與關鍵字仍可能產生，但搜尋網址的取得可能失敗。Linux 若缺少中文字型，產生的圖表可能出現方框。

## 4. 啟動 Socket.IO（選用）

目前 [`js/edit-note.js`](js/edit-note.js) 內的即時協作區塊已被註解，基本操作不需啟動此服務。如要開發即時協作，可另開終端機執行：

```bash
cd socket.io
npm install
node socket.io.js
```

伺服器會監聽 `http://localhost:3000`。要讓功能真正生效，仍需解除前端 Socket.IO 程式碼的註解並完成測試。

## 快速啟動摘要

完成首次資料庫與 Python 環境設定後，日常開發通常只需兩個終端機：

```bash
# 終端機 1：網站
php -S 127.0.0.1:8080 -t .
```

```bash
# 終端機 2：文字分析
source .venv/bin/activate
python app.py
```

然後開啟 <http://127.0.0.1:8080/>。

## 已知問題

- Flask 的 `/` 路由嘗試載入 `templates/index.html`，但專案目前沒有該檔案；請以 `/api` 作為文字分析端點。
- 分享連結程式假設存在 `edit-notebook.html`，但目前專案內沒有這個頁面；筆記本分享尚不完整。

## 主要目錄

```text
.
├── api/          # PHP API
├── css/          # 頁面樣式
├── js/           # 前端行為
├── jieba-tw/     # 繁體中文詞典與中英詞彙對照
├── php/          # 資料庫設定
├── socket.io/    # 選用的即時協作伺服器
├── compose.yaml  # Docker Compose 服務設定
├── Dockerfile    # PHP / Apache 映像
├── Dockerfile.flask # Flask 文字分析映像
├── app.py        # Flask 文字分析 API
└── index.html    # 網站入口
```
