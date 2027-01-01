# 狼人殺工具箱

實體發牌也能用的四個工具：計時器、轉盤、私人筆記、上帝復盤記錄。
網頁是單一檔案 `index.html`，不用伺服器，資料存在使用者自己的裝置。
`sw.js`（離線開啟）、`manifest.webmanifest` 和兩張圖示是輔助檔案，和 `index.html` 放在一起。

打開後先選玩家（計時器、轉盤、私人筆記）或上帝（計時器、轉盤、復盤記錄），兩邊各有自己的一局。

## 修改方式

`index.html` 是打包後的成品，請不要直接改。原始碼在 `src/`。

    npm install
    npm run dev        # 試玩，開 http://localhost:5173/app.html
    npm run build      # 重新產生 index.html
    npm run handbook   # 更新內建的手冊備份

版型和角色都讀社團手冊（ntnuwsc.github.io/werewolf），改手冊就會同步，這裡不用改。

每次更新都在 `src/data/changelog.js` 加一筆，再執行 `node scripts/changelog-md.mjs` 產生專案文件用的更新日誌。

## 社團試算表

`sheet/Code.gs` 和輔助程式共用同一份試算表，用這裡的版本（多了「復盤」分頁）。
部署後的網址等於寫入權限，只貼在法官的裝置，不要放進這個公開專案。

## 網址

- `#timer`、`#wheel`、`#notes`、`#record`：直接打開某個工具
- `#diary`：個人戰績
- `#wheel/board`、`#wheel/custom`：抽版型、自訂轉盤
- `?board=狼王守衛#record`：先選好版型

## 和輔助程式比對

每次修改前先取得 werewolf-system 的最新版，執行 `node scripts/compare.mjs ../werewolf-system`。
顯示「不同」或「有更新」時，先把規則搬過來；看完並處理好後加 `--done` 記下來。

## 測試版和戰績備份

- `npm run build:test` 產生 `test/index.html`（網址 /werewolf-toolbox/test/）。儲存名稱用 `toolboxtest_`，雲端用 `toolboxDiaryTest`，和正式版分開。
- 戰績備份在 `src/lib/cloud.js`（登入、讀寫）、`src/lib/merge.js`（合併）、`src/components/Backup.jsx`（畫面）。`src/lib/env.js` 的 `BACKUP` 可以整個關掉。隱私權說明是 `privacy.html`，改了存的資料要一起改。
