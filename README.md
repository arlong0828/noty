# noty

原本 PHP + MySQL + Flask 版改寫成一個 Cloudflare Worker：`worker/` 是 API，`public/` 是網頁，資料放 D1。

- `npm run dev`：本機執行，使用 `wrangler.local.jsonc`（沒有 AI，AI 筆記會改給固定範本）
- `npm test`：API 測試，包含會員之間不能互相存取
- `npx wrangler deploy`：部署，會自動把斷詞程式複製到 `public/vendor/`

資料表定義在 `worker/schema.js`，資料庫是空的時候會自動建立。關鍵字分析在瀏覽器執行（jieba 加 `public/data/dict-tw.txt` 繁體詞庫）。
正式環境設定在 `wrangler.jsonc`；兩個設定檔有共通欄位，改動時要一起改。
