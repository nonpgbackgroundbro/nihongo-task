# Nihongo Task｜規格單一事實來源

> 本文件整理產品規則、公式與範例。若程式與文件不一致，以本文件為規格；實作層級的取捨另見 `docs/DECISIONS.md`。

## 1. 產品目標

手機優先的日文單字複習 PWA。打開後一次點擊即可開始今日複習；所有使用者資料只存在裝置（IndexedDB），無後端、帳號、追蹤。UI 為繁體中文（台灣用語）。

## 2. 資料

### 2.1 單字

```json
{
  "id": "L01-0001",
  "lesson": 1,
  "jp": "自己紹介",
  "reading": "じこしょうかい",
  "zh": "自我介紹",
  "pos": ["名詞"],
  "example": "…",
  "exampleZh": "…",
  "hasExample": true,
  "kanaOnly": false,
  "boundForm": false,
  "verbGroup": null,
  "verbType": null,
  "verbGroupSource": null,
  "homographGroup": null,
  "synonymGroup": null
}
```

- `id`：`L{課數兩位}-{課內原始順序四位}`，穩定；新增只能追加。
- `pos`：由來源「／」拆分的陣列。允許值：名詞、動詞、イ形容詞、ナ形容詞、副詞、代名詞、接尾詞、感動詞、連語、接頭詞、連體詞、助詞、接續詞、慣用語、助動詞。
- `kanaOnly = jp === reading`。
- `boundForm = jp` 含 `～` 或 `〜`。
- `homographGroup`：同 `(jp, reading)` 的資料共用群組；不去重。
- `synonymGroup`：同 `zh` 的資料共用群組。

### 2.2 量詞

`{ id, cat, counter, meaning, num, reading, irregular }`。`irregular` 由規則讀音比較與音便特徵判定，詳見 DECISIONS D-006。

### 2.3 管線

```text
source/*.ipynb
  → tools/extract_notebook.py → data/raw/*.json
  → data/overrides/*.json（人工、逐筆 reason）
  → tools/build_data.ts → public/data/{words,counters,data-meta}.json
  → tools/validate_data.ts → data/review/{report.md,*.csv}
```

`npm run data:build` 會依序抽取、建置、驗證；驗證的結構錯誤會使指令失敗。

## 3. 學習日

- 當地時間 04:00 換日；03:59 算前一天。
- `getStudyDay(date)` 回傳 `YYYY-MM-DD`。
- 所有「今日」、每日上限、連續天數、統計分組都使用學習日。

## 4. 間隔重複（FSRS）

- 卡片鍵：`(itemType, itemId, direction)`。
- 單字方向：`jp2zh`（預設開）、`zh2jp`（預設關）、`listen`（預設關，無日文語音時停用）。
- 量詞方向：`read`（預設關；可在設定加入每日複習，新卡上限預設 5）。
- 評分：1 忘了／2 困難／3 記得／4 簡單。下方顯示各評分預覽的下次出現時間。
- 作答：新卡（`state = new`）與曾忘記過的卡（`lapses > 0`）在翻面前先出 4 選 1（日→中／中→日／聽音／量詞讀音），
  作答後才顯示完整答案與評分按鈕，並以作答結果預選建議評分（答對＝記得、答錯＝忘了）。
  熟卡維持「翻面 → 自評」的快速流程。使用者可按「直接看答案」跳過，該次不計入答對率。
- 結算的「答題正確率」只統計有作答的卡片；自評分佈另外顯示。
- 目標記憶率預設 0.9；進階可調 0.80–0.95；可開關短期學習步驟與 fuzz。
- 每日上限：新卡 10、複習 100，可由 reviewLog 依學習日計算。新卡定義為評分前狀態 `new` 的 log；複習為其他狀態。
  使用者主動按「再學 N 個新字」時，該次暫時把上限加上 N（手動加學），其餘情況仍受上限約束。
- 會話內 20 分鐘內到期 → 排回本輪佇列；其餘留待下次。
- 佇列：到期複習（越過期越前）→ 新卡；同優先度洗牌。
- 撤銷：還原評分前卡片快照並刪除該筆 reviewLog。

### 4.1 掌握度

- 未學：沒有任何已評分卡片。
- 學習中：已評分過，但啟用方向中最不成熟卡片 `stability < 21` 天或 state 為 learning/relearning。
- 熟悉：所有啟用方向卡片 `stability >= 21` 且不在 learning/relearning。

## 5. 練習

### 5.1 抽題權重

```text
w = 1 + 3 × errRate + (從未作答 ? 0.5 : 0)
errRate = 錯誤次數 / 作答次數（未作答 = 0）
```

以種子亂數做加權、不放回抽樣；同種子結果可重現。

### 5.2 選項通用規則

- 恰好 4 個、互不重複、正解僅一次。
- 候選不足時逐級放寬範圍，最終用全資料集；任何情況不得少於 4 個。
- 同 id、同 homographGroup、同 synonymGroup 不可互為干擾項。
- 與正解 zh 或 jp 相同者排除。

### 5.3 日→中／中→日

1. 候選池：課數 ≤ 所選範圍最大課數；不足放寬到全部。
2. 評分：同 `pos[0]` +3、同課 +2、`zh` 字數差 ≤1 +1。
3. 取最高 12 名，隨機抽 3。
4. 中→日若正解屬 synonymGroup，題幹顯示「詞性＋讀音第一個假名」提示；同群組其他字若出現在選項也判對。

### 5.4 讀音題

- 只考有漢字且非 kanaOnly 的單字。
- 干擾項以規則變形正解讀音：長音增減、促音增減、清濁半濁互換、拗音／長音變化；至少 2 個變形，不足用等長其他讀音。
- 變形不得等於正解、同漢字其他有效讀音，不得以小假名或「ー」開頭，必須是合法假名序列。

### 5.5 量詞題

移植 Notebook `counter_distractors`：
1. 有「っ」→ 去一個「っ」；否則在首音後插入「っ」。
2. は／ば／ぱ、ひ／び／ぴ、ふ／ぶ／ぷ、へ／べ／ぺ、ほ／ぼ／ぽ 清濁半濁替換。
3. 不足補「っ」「ー」、去尾音。
4. 仍不足時從同類別其他讀音補，最後放寬到全量詞資料。

另有「聽音選數字」與「看讀音選寫法」。

### 5.6 聽音選字／聽寫

- 播放 reading。聽音選字選項為 4 個日文詞形，干擾項優先拍數 ±1、編輯距離 ≤2。
- 聽寫輸入假名（羅馬字即時轉換）；boundForm 不出此題與聽音題。
- 可選提示中文，預設關。

### 5.7 判分正規化

NFKC → 去前後與中間空白 → 片假名轉平假名 → 去「～」「〜」→ 全形括號內容可有可無（「あの（う）」接受「あのう」「あの」）→ 含「／」者拆開各自正確。聽寫比 `reading`；中→日輸入比 `jp` 或 `reading`。同 synonymGroup 判對並提示另一個說法。

### 5.8 錯題本

- 答錯自動加入，錯誤類型：字義、讀音、聽力、量詞。
- 錯題本練習連續答對 3 次自動移出（歷史保留）。
- 練習不改 FSRS 排程。

## 6. 連續天數

- 有效學習日：SRS 評分數＋練習作答數 ≥ 5。
- 每連續 7 個有效日獲得 1 次補救，最多持有 2 次。
- 缺席一天且有補救 → 自動使用，連續天數保留；沒有補救則歸零。
- `computeStreak(activeDays, today)` 回傳目前天數、最長天數、補救餘額、被補救日期與是否中斷。

## 7. 儲存

Dexie 資料表：`cards`、`reviewLog`（只追加）、`attempts`、`wrongbook`、`stars`、`decks`、`settings`（單筆）、`meta`。靜態資料不進 IndexedDB。

每次評分或作答立即寫入。schemaVersion 與空遷移框架先行。匯出 JSON 含 schemaVersion、dataVersion、全部使用者資料；匯入用 zod 驗證並預覽筆數。距上次匯出 >14 天且複習 ≥100 時首頁顯示提醒。

## 8. 畫面

底部 5 分頁：首頁、學習、練習、單字庫、統計；設定在右上角。手機優先；桌機置中 480–720px。

- 首頁：3 步引導、開始今日複習、今日進度、連續天數、近 7 天柱狀圖、完成狀態與加碼。
- 學習：10 張一輪、翻面、四評分＋下次時間、快捷鍵、撤銷、發音、收藏、牌組。
- 練習：模式→範圍→題數；作答後不自動跳題、立即回饋、結算錯題。
- 單字庫：搜尋（漢字／假名／羅馬字／中文）、篩選、詳情、量詞分頁。
- 量詞：速查表（1–10＋何、易錯標記）與三種題型。
- 統計：熟練度地圖、30 天量、正確率、詞性正確率、最弱 20、連續日曆；手寫 SVG＋文字替代。
- 設定：上限、課範圍、方向、量詞、讀音、發音、速度、主題、減少動畫、FSRS、備份、清除、版本、授權。

## 9. 發音與輸入

- `speechSynthesis`，處理 `voiceschanged`，選 `ja-JP`。無日文語音時隱藏發音相關按鈕與聽力題，並在設定一次性說明。
- 朗讀用 `reading`（移除「～」）；例句直接朗讀例句文字。
- 每次先 `cancel()`；必須由手勢觸發；速度 0.6–1.0。
- wanakana 羅馬字轉假名；IME 組字中不得干擾。
- 輸入框 `autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false"`。

## 10. 視覺與無障礙

- 暖白底、靛藍主色、朱色少量強調；圓角 16px；柔和陰影；深色模式深藍灰。
- 正確／錯誤用圖示＋文字＋顏色；WCAG AA；點擊區 ≥44×44px；安全區 padding。
- 尊重 `prefers-reduced-motion` 與設定。
- 鍵盤完整可用；aria-live 回饋；圖示按鈕有 aria-label；空／載入／錯誤狀態。

## 11. PWA 與部署

- manifest `zh-Hant`、standalone、maskable 圖示。
- Service Worker 預快取殼層與資料 JSON；離線可用。
- 新版提示「有新版本，重新載入」，session 中絕不自動重新整理。
- base 與 scope 由 `VITE_BASE_PATH` 控制，支援 GitHub Pages 子路徑。
- 公開部署：GitHub Pages（`gh-pages` 分支），網址 <https://nonpgbackgroundbro.github.io/nihongo-task/>；`robots.txt` 阻擋索引；公開連結與教材授權提醒見 README。

## 12. 品質門檻

- Vitest 與 Playwright 全部通過；`npm run build` 成功；資料驗證通過。
- Lighthouse 行動裝置：Performance ≥90、Accessibility ≥95、可安裝。
- 首屏 JS（gzip，不含資料 JSON）≤250KB。
