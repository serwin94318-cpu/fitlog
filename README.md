# FitLog 健身紀錄

個人用的健身與居家訓練紀錄 Web App（PWA），手機優先、暗黑介面。資料只存在你手機瀏覽器的 `localStorage`，不會上傳到任何伺服器。

網址：https://serwin94318-cpu.github.io/fitlog/

## 功能
- 課表模板（健身房 Day A / Day B、居家啞鈴循環、躺床核心、睡前伸展）與自訂動作庫
- 訓練執行：上次成績自動帶入、組間休息倒數、計時類動作倒數/碼錶、熱身組（W）、RPE
- HIIT／循環計時器、計時課表自動循環
- 歷史月曆、PR 追蹤、最大重量 / 預估 1RM / 訓練容量折線圖、體重變化圖
- 補登過去的訓練（選日期、時間、總時長）
- JSON 匯出 / 匯入備份
- 透過 iPhone「捷徑」把體重、體脂、腰圍寫入 Apple 健康，並可一次補傳過去的紀錄

## 加到 iPhone 主畫面
用 Safari 開啟網址 → 分享 → 加入主畫面。之後可離線使用。

## 從舊網址搬資料
資料是跟著網址存的。舊的預覽版到「設定 → 匯出 JSON / 複製 JSON」，在新網址「設定 → 匯入 JSON / 貼上還原」。

## Apple 健康捷徑
在 App「設定 → Apple 健康（透過捷徑）」有逐步說明。捷徑接收的文字是 JSON，例如：

```json
{"date":"2026-12-17","weight":72.4,"bodyFat":18.2,"waist":80}
```

`weight` 一律為 kg，`bodyFat` 為 %，`waist` 為 cm；沒填的欄位不會出現。

「補傳」捷徑收到的是 `{"items":[{...},{...}]}`，每次最多 60 筆。

## 開發
```bash
npm install
node build.js   # 產生 index.html（單檔）與 docs/（GitHub Pages 網站）
```
原始碼在 `src/`（React + Tailwind + Lucide），`build.js` 會用 esbuild 與 Tailwind 打包成單一 HTML，並在 `docs/` 放 manifest、圖示與 service worker。
