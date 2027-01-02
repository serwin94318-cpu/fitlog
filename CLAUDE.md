# FitLog 開發說明

個人健身紀錄 PWA（React 18 + Tailwind + lucide-react），資料只存在瀏覽器 localStorage。介面文字使用繁體中文（台灣）。

## 建置與部署
- `npm ci` 後執行 `npm run build`（= `node build.js`）：產生單檔 `index.html`，並輸出 GitHub Pages 網站到 `docs/`。
- `npm run dev`：開發伺服器（dev.js）http://localhost:5173，監看 src/ 自動重建與重新整理；開發模式不會改動 docs/。
- GitHub Pages 從 `main` 分支的 `/docs` 提供網站：https://serwin94318-cpu.github.io/fitlog/
- 改完原始碼一定要重新執行 `node build.js`，並把 `src/` 與 `docs/` 一起 commit、push 到 `main`，網站才會更新。

## 程式結構（src/）
- `store.jsx`：預設動作與課表、資料版本與 migrate()（目前第 33 版）、所有存取資料的 action
- `lib.js`：工具函式，包含加重建議 suggestNext、自動熱身 warmupSets、單側訓練量 setVolume（單側動作可開 exercise.splitSides：每組是左、右兩列 set.side，訓練畫面做完一邊直接換邊、上次左對左右對右）、輔助動作（exercise.assisted，例如輔助引體向上機：重量越小越強，建議減輔助、PR 看最少輔助、不算訓練容量）、器材 EQUIPMENT（徒手、彈力帶不能加公斤：isNoLoad，進步改加次數、不產生熱身組）、組別 SET_KINDS（熱身 isWarmup、遞減/力竭 kind）、每週目標 weekGoalStats
- `backup.js`：備份匯出、備份提醒、持久保存、iCloud 備份（runICloudBackup，透過捷徑）
- `sport.jsx`：記錄羽球（log.mode = 'sport'）與訓練負荷卡片；負荷計算在 lib.js 的 logLoad / loadStats
- `readiness.jsx`：訓練前狀態檢查畫面（分數與建議在 lib.js 的 readinessAdvice），比賽週也會帶出減量與跳過腿部的選項
- 課表可以標「固定輕量」（routine.light，例如賽前啟動）：不給進步建議、次數照課表目標、賽前不減量也不跳過動作
- `matches.jsx`：比賽行事曆（存在 settings.matches）與首頁比賽卡片；賽前階段判斷在 lib.js 的 matchPhase
- `musclemap.jsx`：肌群熱力圖；目標肌群文字對應到區塊的規則在 lib.js 的 MUSCLE_MAP / exerciseRegions
- `hiit.jsx`：HIIT／循環計時（30 秒提示 settings.hiit.cue30、背景音樂 settings.hiit.music = off/beat/own、語音提示 settings.hiit.voice，台詞在 voiceLine；語音函式 speak 在 lib.js）；`music.js`：內建節拍，用 Web Audio 即時合成，動作／休息時強弱不同
- `video.jsx`：示範影片在 App 內播放；`videos.js` 是每個動作挑好的 YouTube 影片（編號可加 @秒數 指定開始時間；新增預設動作時兩邊都要補：VIDEOS 與搜尋關鍵字 QUERY），使用者自己貼的連結是 exercise.video
- `update.jsx`：打開或切回 App 時比對 version.json，有新版就重新載入（訓練中、開著視窗時只提示）；版本 = 建置時間，顯示在設定最下面
- `level.js`：等級系統的規則（XP、階級、五項能力、每週任務），全部從 logs 即時計算、不存資料；`levelui.jsx`：首頁等級卡、詳細頁、新增紀錄後的升級畫面。settings.levels = false 可關閉
- `sore.js`：隔天痠痛的規則（data.soreness，一天一筆；很痠先不加重、會痛提醒跳過、痠超過 3 天的統計）；`soreui.jsx`：首頁提醒、填寫畫面、歷史頁紀錄、訓練中的提醒
- 備份檔的 version 固定是 1，資料版本寫在 dataVersion，還原時 migrate() 看 dataVersion
- `ai.jsx`：把紀錄整理成給 AI 分析的文字（buildAiPrompt）與「請 AI 分析」畫面
- `workout.jsx`：首頁、課表編輯、訓練畫面（也用於補登與編輯過去紀錄）
- `history.jsx`、`exercises.jsx`、`settings.jsx`、`charts.jsx`、`backfill.jsx`、`ui.jsx`

## 吃了沒（meds/）
- 給家人朋友用的吃藥／保健食品紀錄，與 FitLog 無關的獨立小工具：https://serwin94318-cpu.github.io/fitlog/meds/ 。純 HTML + JS（不經 esbuild），build.js 直接複製到 docs/meds/
- 資料在 localStorage 的 `meds.v1`（格式寫在 index.html 開頭），讀取與還原都經過 clean()。修改項目前要先 freeze()，過去每天該吃的清單才不會被改掉
- 時段可以是固定時間，也可以是 FLEX（睡醒、第一餐後、午餐後、晚餐後、睡前；db.by 是最晚提醒時間，顯示用 label()、換成時刻用 clock()）。一天從凌晨 4 點（DAY_START）開始算，日期一律用 today()，不要直接用 new Date()
- 點一下記成現在吃的；已記的再點一次開 whenDlg() 改實際時間或刪除。log 的 at 是實際吃的時間，null = 有吃但不記得幾點
- 兩人同步（選用）：使用者自己的 Google 試算表 + Apps Script（meds/sync-script.txt，改了它要請使用者重新貼上並更新部署）。每人一份資料、只寫自己的，用 rev 判斷衝突；同一人兩支手機才會 merge()。看對方時用 as() 暫時換掉 db，只能讀
- 準時提醒靠匯出行事曆（.ics／Google 日曆連結），活動標題不寫品名
- 兩個 service worker 同網域，只能清自己的快取（meds- 開頭的歸這裡）

## 注意
- 重量一律以 kg 儲存，顯示時再換算單位。
- 修改資料結構時要提高 `DATA_VERSION` 並在 `migrate()` 中處理舊資料，不能讓使用者手機上的紀錄遺失。
- 不要覆蓋使用者自己的課表與動作。
