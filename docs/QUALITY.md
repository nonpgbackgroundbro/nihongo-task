# 品質實測紀錄

本文件保存每個里程碑的實測數字，作為第 13 節的證據。所有數字都是在 `npm run build` 後、以 `npm run preview`（http://localhost:4188）服務的 production build 上量測。

## Lighthouse（行動裝置模擬）

指令：

```bash
npm run build && npm run preview
npx lighthouse http://localhost:4188/ \
  --only-categories=performance,accessibility,best-practices,seo \
  --form-factor=mobile --screenEmulation.mobile --throttling-method=simulate \
  --chrome-flags="--headless=new --no-sandbox" --output=json --quiet
```

| 類別 | 分數（門檻） | 連續兩次實測 |
|---|---|---|
| Performance | ≥ 90 | **97 / 97** |
| Accessibility | ≥ 95 | **100 / 100** |
| Best Practices | — | **100 / 100** |
| SEO | — | **100 / 100** |

核心指標（兩次一致）：FCP 0.8 s、LCP 2.6 s、TBT 0 ms、CLS 0。

> 註：Lighthouse 12 已移除 PWA 類別，「可安裝」改以 e2e 檢查 manifest（`zh-Hant`、`standalone`、maskable 圖示、192/512 圖示）與 Service Worker 預快取（`index.html`、`data/words.json`、`data/counters.json`）驗證，見 `e2e/pwa.spec.ts`。

## GitHub Pages 部署實測（2026-12-21）

站台：<https://nonpgbackgroundbro.github.io/nihongo-task/>（repo：<https://github.com/nonpgbackgroundbro/nihongo-task>，public）

- 建置與部署：`npm run deploy`（`VITE_BASE_PATH=/nihongo-task/` → `dist/` → `gh-pages` 分支）；Pages Source 為 `gh-pages` / root。
- Lighthouse 行動裝置模擬（實際公開網址）：

| 類別 | 分數 |
|---|---:|
| Performance | **99** |
| Accessibility | **100** |
| Best Practices | **100** |
| SEO | **100** |

核心指標：FCP 0.9 s、LCP 2.1 s、TBT 0 ms、CLS 0。

- 首屏 JS 大小（GitHub Pages 實際 gzip 傳輸）：主入口 `assets/index-*.js` 160,965 bytes ＋ `assets/rolldown-runtime-*.js` 450 bytes ＝ **161,415 bytes（約 157.6 KiB）**；CSS 5,415 bytes（gzip）。門檻 ≤ 250 KB。
- Playwright 瀏覽器實測（手機 390×844、桌機 1280×800）：manifest 載入正常（`start_url` / `scope` 為 `/nihongo-task/`）、Service Worker scope 正確、直接開啟並重整 `#/settings` 深層連結正常、離線重整仍可顯示內容、console error 0。
- `robots.txt` 回傳 `Disallow: /`。
- 截圖：`76-pages-home-light-mobile.png`、`76-pages-home-light-desktop.png`（首次開啟引導畫面）。

## 首屏 JS 大小（gzip，不含資料 JSON）

| 檔案 | gzip |
|---|---:|
| 主入口 `assets/index-*.js` | **156.7 KB** |
| 樣式 `assets/index-*.css` | 5.1 KB |
| 合計首屏 | **161.8 KB** |
| 門檻 | ≤ 250 KB |

其餘路由以動態載入拆包（皆不計入首屏）：`SettingsPage` 30.6 KB、`StatsPage` 3.4 KB、`WordDetailPage` 2.2 KB、`CounterPage` 1.5 KB、`DecksPage` 1.5 KB、`WrongbookPage` 1.4 KB。

資料 JSON（離線預快取，不算 JS）：`words.json` 364 KB、`counters.json` 32 KB、`data-meta.json` 0.8 KB。

## 測試

| 類型 | 指令 | 結果 |
|---|---|---|
| 邏輯（Vitest） | `npm test` | 106 passed / 106 |
| 端對端（Playwright，手機 390×844 與桌機 1280×800） | `npm run test:e2e` | 86 passed / 86 |
| 資料驗證 | `npm run data:validate` | 0 error / 0 warning |
| 建置 | `npm run build` | 成功 |

Playwright 情境分佈（每個情境都跑手機與桌機兩個視窗）：

| 檔案 | 情境數 | 內容 |
|---|---:|---|
| `e2e/mvp.spec.ts` | 6 | 首次使用→完成一輪→重整後進度仍在（含答題正確率）、額度用完後手動加學、卡片加入錯題本／Z 鍵撤銷、單字庫搜尋與詳情、離線完成閃卡、底部分頁與安全區 |
| `e2e/practice.spec.ts` | 5 | 日→中／中→日／讀音／量詞題、錯題本生命週期（答錯→連續答對 3 次移出→歷史保留） |
| `e2e/speech.spec.ts` | 6 | 聽音選字、聽寫（羅馬字轉假名）、輸入錯誤顯示正解、IME 組字不干擾、無日文語音時的降級 |
| `e2e/counters.spec.ts` | 5 | 量詞速查表（16 類、易錯）、三種量詞題型、量詞加入每日複習、牌組生命週期、收藏作為範圍 |
| `e2e/stats.spec.ts` | 5 | 熟練度地圖跳轉、跨日連續與補救、有效學習日門檻、空狀態、一輪後統計增加 |
| `e2e/a11y.spec.ts` | 6 | axe（WCAG 2.0/2.1 A+AA）× 10 畫面 × 淺色／深色、圖示按鈕名稱、減少動畫、鍵盤操作、aria-live 與焦點 |
| `e2e/pwa.spec.ts` | 5 | manifest、SW 預快取、更新提示不自動重整、離線切換分頁、實際升版啟用 waiting SW |
| `e2e/backup.spec.ts` | 2 | 匯出→清除→匯入還原、損壞檔案被拒絕 |
| `e2e/smoke.spec.ts` | 3 | 18 條路由無 console error／未處理 rejection、未知路由不白畫面、載入失敗可重試 |

### 驗證失敗會讓建置失敗（實測）

```bash
# 加入不合法的詞性 override
npm run build   # → exit=1，訊息：invalid pos: L01-0001:形容詞
# 移除後
npm run build   # → exit=0
```

## 無障礙

- 以 axe-core（WCAG 2.0/2.1 A + AA）掃描 10 個主要畫面 × 淺色／深色主題，皆 0 違規（`e2e/a11y.spec.ts`）。
- 以 Lighthouse 驗證，Accessibility 100。
- 鍵盤操作（空白鍵翻面、1–4 評分、撤銷、Tab 順序）、aria-live 回饋、圖示按鈕 aria-label 皆有自動化測試。
- 正確／錯誤一律以「圖示＋文字＋顏色」三重呈現。

## 截圖

`docs/screenshots/` 內含每個里程碑的主要畫面截圖，檔名 `{序號}-{畫面}-{mobile|desktop}.png`：

- `mobile` = 390×844（deviceScaleFactor 2）
- `desktop` = 1280×800
- 序號 30–36 為深色模式；40 以後是後續修正（練習範圍滑桿、卡片動作、設定、複習作答、SVG 圖示）的截圖；60–65 為圖示改版（淺色 60–62、深色 63–65）；66–67 為 PWA 更新提示（淺色／深色）；68–75 為移除頑固字後的畫面（首頁／統計／練習／單字庫，淺色 68–71、深色 72–75）；76 為 GitHub Pages 公開部署的首頁首次開啟畫面

重跑截圖：

```bash
npm run build && npm run preview     # 另一個終端
SEED_DEMO=1 SCREENSHOT_STEPS='[{"name":"01-home","hash":"/","wait":1500}]' node tools/screenshots.mjs
```

## Service Worker 狀態追蹤

### 瀏覽器 DevTools（Chrome / Edge）

1. 開啟 `http://localhost:4188`（或已安裝的 PWA 視窗），按 ⌥⌘I 打開開發者工具。
2. 切到 **Application** 分頁：
   - **Service Workers**：看 Status（`activated and is running`）、`#N` 編號、Update 週期，以及右上角 **Update**、**Skip waiting**、**Unregister** 按鈕；下方有 `Update on reload`、`Bypass for network` 等選項。
   - **Cache Storage**：展開 `workbox-precache-*`，可看目前快取住的 `index.html` 與 `data/*.json`。
   - **Storage → Clear site data**：卡在舊版時最快復原的方法（會清掉 IndexedDB 學習資料，請先匯出備份）。
3. 在 Console 用 `navigator.serviceWorker.getRegistration()` 查目前狀態：

```js
const reg = await navigator.serviceWorker.getRegistration();
console.log({
  active: reg?.active?.state,       // 'activated' / 'activating' / 'redundant'
  waiting: reg?.waiting?.state,     // 新下載好、等接手的新版
  installing: reg?.installing?.state,
  controller: navigator.serviceWorker.controller?.state, // null＝首次尚未受控
});
```

4. 驗證版本切換：
   - 在等待中時會看到 `waiting: 'installed'`。
   - 按下 App 的「重新載入」後應變成 `waiting: null`、`active: 'activated'`，再重整就會載入新版 assets。
   - 程式端流程：`src/app/pwa.ts` 的 `applyUpdate()` 對 `reg.waiting` 送 `{ type: 'SKIP_WAITING' }`，輪詢等到新 SW `activated` 才 `location.reload()`；可在 DevTools 手動按 **Skip waiting** 得到同樣效果。

### 本專案自動化驗證

`e2e/pwa.spec.ts` 的「實際升版」測試會改動 `dist/sw.js` 模擬新部署、呼叫 `registration.update()`，確認橫幅出現、按下按鈕後由新版 SW 接手，最後還原檔案。
