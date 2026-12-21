# Nihongo Task

日文 1–18 課單字與量詞複習 PWA。手機優先、離線可用、資料只留在裝置上。

> **版權聲明**：單字與例句來自教材，僅供個人／班級使用。公開部署前請先確認授權。

## 快速開始

需求：Node.js 22+、npm。資料管線需要 Python 3（僅第一次或更新資料時）。

```bash
npm install
npm run data:build   # 從 source/ Notebook 抽取並驗證資料
npm run dev          # http://localhost:4188
```

- 建置：`npm run build`
- 預覽 production：`npm run preview`（http://localhost:4188）
- 單元測試：`npm test`
- 端對端測試：`npx playwright install chromium` 後 `npm run test:e2e`（會自動建置並啟動 preview，涵蓋手機 390×844 與桌機 1280×800）
- 截圖：`npm run build && npm run preview` 後
  `SEED_DEMO=1 SCREENSHOT_STEPS='[{"name":"01-home","hash":"/","wait":1500}]' node tools/screenshots.mjs`
- 產圖示：`npm run icons`

## 驗收

1. `npm install`
2. `npm run data:build`（應顯示 0 error / 0 warning）
3. `npm run build`（成功；首屏 JS 約 161 KB gzip）
4. `npm test`（106 項）
5. `npm run test:e2e`（86 項）
6. `npm run preview` 後以瀏覽器開啟，依序試：首次引導 → 開始今日複習 → 評分 → 重整 → 練習 → 錯題本 → 單字庫 → 量詞 → 統計 → 設定匯出

品質實測數字與螢幕截圖清單見 `docs/QUALITY.md` 與 `docs/screenshots/`；規格單一事實來源為 `docs/SPEC.md`，決策與假設為 `docs/DECISIONS.md`。

## 資料更新流程

```text
source/*.ipynb → tools/extract_notebook.py → data/raw/*.json
               → data/overrides/*.json → tools/build_data.ts
               → public/data/*.json → tools/validate_data.ts
               → data/review/report.md 與人工確認清單
```

- `npm run data:build` 一鍵完成抽取、建置、驗證。結構驗證失敗會讓建置失敗。
- 人工修正只放在 `data/overrides/words.json`，每筆必須有 `reason`。資料有疑義時不自行修改，列入 `data/review/`。
- 更新資料後資料版本會改變，App 會在下一次啟動使用新資料；已刪除的 id 會略過而不崩潰。
- `data/raw/` 與 `public/data/` 都應 commit，部署不需要 Python 或 Notebook。

## 部署

### Cloudflare Pages

- Build command：`npm run build`
- Output directory：`dist`
- 不需設定 rewrite；路由使用 HashRouter。

### GitHub Pages（目前採用）

- 網址：<https://nonpgbackgroundbro.github.io/nihongo-task/>
- Repo：<https://github.com/nonpgbackgroundbro/nihongo-task>（public；GitHub Pages 免費方案需要）
- 建置：`npm run build:web`（只建置前端；資料檔已 commit，不需要 Python）
- 部署：`npm run deploy` 會以 `VITE_BASE_PATH=/nihongo-task/` 建置，並把 `dist/` 推到 `gh-pages` 分支
- Pages 設定：Source 選 `gh-pages` 分支、`/ (root)`

更新內容後執行 `npm run deploy`，約 1 分鐘後生效。若日後改用自訂網域或 `https://<user>.github.io/` 根站，需調整 `package.json` 的 `deploy` 腳本與 `VITE_BASE_PATH` 後重新部署。

`VITE_BASE_PATH` 同時套用到 Vite base、manifest start_url / scope 與 Service Worker。

> 公開連結代表 `dist` 內的單字與例句也能被下載；目前資料為教材內容，僅供班級使用，請勿任意再散布。公開 repo 也代表 `source/`、`data/` 的教材內容可被查看。

## 備份與換裝置

設定 →「匯出備份」下載 JSON（含 schemaVersion、dataVersion 與全部使用者資料）。換裝置時在新裝置匯入即可還原。資料只存在瀏覽器 IndexedDB，清除網站資料會一併清除；建議定期匯出。

## 授權

程式碼可依專案需求使用；教材單字與例句的著作權屬原教材權利人。**僅供個人／班級使用，公開部署前請先確認授權。**
