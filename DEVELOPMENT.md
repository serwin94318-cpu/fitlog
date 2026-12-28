# 在電腦上用 VS Code 開發 FitLog

這份說明帶你把 FitLog 下載到電腦、用 VS Code 打開、在瀏覽器裡邊改邊看，最後把修改推上網站。

## 一、第一次要安裝的東西（各裝一次就好）

| 軟體 | 用途 | 下載 |
|---|---|---|
| **Node.js**（選 LTS 版，20 以上） | 建置 App、跑開發伺服器 | https://nodejs.org |
| **Git** | 下載專案、把修改推上 GitHub | https://git-scm.com（Mac 可略過，第一次用時會提示安裝） |
| **Visual Studio Code** | 編輯程式 | https://code.visualstudio.com |

裝好後，打開終端機（Mac：「終端機」；Windows：「PowerShell」），輸入下面兩行，看到版本號就代表成功：

```bash
node -v
git --version
```

## 二、下載專案並用 VS Code 打開

1. 打開 VS Code，按 `Ctrl+Shift+P`（Mac：`Cmd+Shift+P`），輸入 **Git: Clone** 後按 Enter。
2. 貼上網址：`https://github.com/serwin94318-cpu/fitlog`
3. 選一個資料夾存放（例如「文件」），完成後點「**開啟**」。
4. 第一次要登入 GitHub 時，VS Code 會跳出視窗，照著登入即可。
5. 右下角如果出現「這個專案建議安裝擴充功能」，點「**安裝**」（Tailwind CSS 提示和 Claude Code）。

## 三、安裝套件（第一次，或 package.json 有變動時）

在 VS Code 上方選單點「**終端機 → 新增終端**」，輸入：

```bash
npm ci
```

會下載 React、Tailwind 等套件到 `node_modules/`，大約一分鐘。

## 四、邊改邊看（開發模式）

```bash
npm run dev
```

或按 `Ctrl+Shift+B`（Mac：`Cmd+Shift+B`）執行預設工作。看到下面的訊息後，用瀏覽器打開 **http://localhost:5173**：

```
  FitLog 開發伺服器
  電腦：   http://localhost:5173
  同 Wi-Fi 的手機：http://192.168.x.x:5173
```

- 改完 `src/` 裡的檔案並**存檔**，瀏覽器會自動重新整理。
- 用 Chrome 時按 `F12` →「切換裝置」圖示，可以用手機尺寸預覽。
- 要停止就在終端機按 `Ctrl+C`。

**注意：**
- 電腦瀏覽器裡的資料和你手機上的資料是**分開的**。想用真實資料測試，在手機匯出備份，再到電腦版的「設定 → 資料備份 → 匯入 JSON」。
- 手機連「同 Wi-Fi」的網址只適合看畫面。複製到剪貼簿、iCloud 備份、加到主畫面這些功能需要 https，要用正式網站測。

## 五、資料夾結構

```
fitlog/
├─ src/                 ← 程式碼都在這裡
│  ├─ main.jsx          進入點、底部分頁
│  ├─ store.jsx         預設動作與課表、資料存取、資料版本升級（migrate）
│  ├─ lib.js            共用函式：格式化、加重建議、熱身組、組別、狀態檢查、負荷計算、每週目標
│  ├─ workout.jsx       首頁、課表編輯、訓練畫面
│  ├─ history.jsx       歷史月曆、每次紀錄、每週趨勢
│  ├─ exercises.jsx     動作庫與每個動作的圖表
│  ├─ settings.jsx      設定、備份、Apple 健康、iCloud
│  ├─ hiit.jsx          HIIT 計時器（含 30 秒提示、音樂選項）
│  ├─ video.jsx         動作示範影片（App 內播放）
│  ├─ level.js          等級系統的計算規則
│  ├─ levelui.jsx       等級卡、詳細頁、升級畫面
│  ├─ sore.js           隔天痠痛的規則
│  ├─ soreui.jsx        痠痛的填寫、紀錄與提醒畫面
│  ├─ videos.js         每個動作挑好的 YouTube 影片
│  ├─ update.jsx        檢查新版並自動更新
│  ├─ music.js          循環訓練的內建背景節拍（Web Audio 合成）
│  ├─ sport.jsx         記錄羽球、訓練負荷卡片
│  ├─ readiness.jsx     訓練前狀態檢查
│  ├─ matches.jsx       比賽行事曆
│  ├─ musclemap.jsx     肌群熱力圖
│  ├─ backfill.jsx      補登過去的訓練
│  ├─ ai.jsx            「請 AI 分析」整理文字
│  ├─ backup.js         匯出、備份提醒、iCloud 備份
│  ├─ charts.jsx / ui.jsx  圖表與共用介面元件
│  └─ app.css           Tailwind 與全域樣式
├─ public/              圖示、manifest（會原樣複製到網站）
├─ template.html        網頁外殼（字型、meta）
├─ sw.template.js       離線快取（service worker）
├─ build.js             正式建置
├─ dev.js               開發伺服器
├─ docs/                ← 建置產物，GitHub Pages 網站就是這個資料夾。不要手動改
├─ CLAUDE.md            給 Claude 看的開發說明
└─ README.md
```

## 六、改完怎麼推上網站

1. 先停掉開發伺服器（`Ctrl+C`），執行正式建置：
   ```bash
   npm run build
   ```
   這會更新 `docs/`，網站就是用這個資料夾。
2. 點 VS Code 左邊的「**原始檔控制**」圖示（分支形狀）。
3. 在上方訊息欄寫這次改了什麼，例如「新增側平舉動作」，按「**提交**」（Commit）。
4. 按「**同步變更**」（Sync / Push）。
5. 等 1～2 分鐘，手機上的 https://serwin94318-cpu.github.io/fitlog/ 重新整理一兩次就是新版。

**一定要先 `npm run build` 再提交**，不然只改了原始碼，網站不會更新。

如果同步時說遠端有新的變更（例如你在手機上叫 Claude 改過），先點「**提取**」（Pull）再同步。

## 七、在 VS Code 裡叫 Claude 幫你改

裝好 **Claude Code** 擴充功能後，點側邊欄的 Claude 圖示，直接用中文說要改什麼，例如「在動作庫加一個啞鈴側平舉」。Claude 會先讀 `CLAUDE.md`，知道怎麼建置和注意事項。改完後照第六步建置、提交、同步即可，也可以直接請 Claude 幫你做。

## 常見問題

- **`npm` 不是內部或外部命令**：Node.js 沒裝好，或裝完沒重開 VS Code。重開 VS Code 再試。
- **`Port 5173 is already in use`**：開發伺服器已經開著了。關掉其他終端機，或用 `PORT=5174 npm run dev`（Windows：`$env:PORT=5174; npm run dev`）。
- **畫面沒有更新**：看終端機有沒有紅色的「建置失敗」，通常是語法錯誤，訊息會寫出檔名和行號。
- **改資料結構**：要提高 `src/store.jsx` 裡的 `DATA_VERSION`，並在 `migrate()` 處理舊資料，不然手機上的舊紀錄可能讀不到。
