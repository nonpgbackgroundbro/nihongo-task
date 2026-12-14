/**
 * 資料驗證＋對帳＋人工確認清單。
 * 結構性錯誤會讓指令以非 0 結束（建置失敗）；對帳差異只標示，不刪改資料。
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { POS_VALUES, type CounterItem, type Word } from '../src/domain/types.ts';
import { classifyVerb, GODAN_RU_EXCEPTIONS, judgeCounterIrregular, looksLikeVerb } from './build_data.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC_DATA = join(ROOT, 'public', 'data');
const RAW = join(ROOT, 'data', 'raw');
const REVIEW = join(ROOT, 'data', 'review');
const OVERRIDES = join(ROOT, 'data', 'overrides', 'words.json');

interface RawWord {
  sourceIndex: number;
  sourceOrderInLesson: number;
  lesson: number;
  jp: string;
  reading: string;
  zh: string;
  pos: string;
  example: string;
  exampleZh: string;
}

interface RawCounter {
  sourceIndex: number;
  cat: string;
  counter: string;
  meaning: string;
  num: string;
  reading: string;
}

interface OverrideFile {
  words: { id: string; set: Record<string, unknown>; reason: string }[];
}

const errors: string[] = [];
const warnings: string[] = [];

function fail(message: string) {
  errors.push(message);
}

function warn(message: string) {
  warnings.push(message);
}

function csvEscape(value: unknown): string {
  const text = String(value ?? '');
  if (/[",\n]/.test(text)) return `"${text.replaceAll('"', '""')}"`;
  return text;
}

function writeCsv(name: string, headers: string[], rows: unknown[][]) {
  const content = [headers, ...rows].map((row) => row.map(csvEscape).join(',')).join('\n') + '\n';
  writeFileSync(join(REVIEW, name), content, 'utf8');
}

function countValues(values: string[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const value of values) map.set(value, (map.get(value) ?? 0) + 1);
  return map;
}

function main() {
  const words = JSON.parse(readFileSync(join(PUBLIC_DATA, 'words.json'), 'utf8')) as Word[];
  const counters = JSON.parse(readFileSync(join(PUBLIC_DATA, 'counters.json'), 'utf8')) as CounterItem[];
  const meta = JSON.parse(readFileSync(join(PUBLIC_DATA, 'data-meta.json'), 'utf8'));
  const rawWords = JSON.parse(readFileSync(join(RAW, 'words.raw.json'), 'utf8')) as RawWord[];
  const rawCounters = JSON.parse(readFileSync(join(RAW, 'counters.raw.json'), 'utf8')) as RawCounter[];
  const overrideFile = JSON.parse(readFileSync(OVERRIDES, 'utf8')) as OverrideFile;

  mkdirSync(REVIEW, { recursive: true });

  // ---------- 結構驗證 ----------
  const ids = new Set<string>();
  for (const word of words) {
    if (!/^L\d{2}-\d{4}$/.test(word.id)) fail(`invalid word id: ${word.id}`);
    if (ids.has(word.id)) fail(`duplicate word id: ${word.id}`);
    ids.add(word.id);
    if (!Number.isInteger(word.lesson) || word.lesson < 1 || word.lesson > 18) fail(`${word.id}: lesson out of range`);
    for (const field of ['jp', 'reading', 'zh'] as const) {
      if (typeof word[field] !== 'string' || word[field].trim() === '') fail(`${word.id}: empty ${field}`);
    }
    if (!Array.isArray(word.pos) || word.pos.length === 0) fail(`${word.id}: empty pos`);
    for (const pos of word.pos) {
      if (!(POS_VALUES as readonly string[]).includes(pos)) fail(`${word.id}: invalid pos ${pos}`);
    }
    if (typeof word.hasExample !== 'boolean') fail(`${word.id}: hasExample not boolean`);
    if (word.hasExample !== word.example.trim().length > 0) fail(`${word.id}: hasExample inconsistent`);
    if (word.kanaOnly !== (word.jp === word.reading)) fail(`${word.id}: kanaOnly inconsistent`);
    if (word.boundForm !== (word.jp.includes('～') || word.jp.includes('〜'))) fail(`${word.id}: boundForm inconsistent`);
    if (word.pos.includes('動詞') && looksLikeVerb(word.jp, word.reading)) {
      if (!word.verbGroup || !word.verbType) fail(`${word.id}: verb missing verbGroup/verbType`);
    }
  }

  const expectedLessons = Array.from({ length: 18 }, (_, i) => i + 1);
  for (const lesson of expectedLessons) {
    if (!words.some((w) => w.lesson === lesson)) fail(`lesson ${lesson} has no words`);
  }

  const counterIds = new Set<string>();
  const emptyCounterRows: unknown[][] = [];
  for (const counter of counters) {
    if (!/^C-\d{4}$/.test(counter.id)) fail(`invalid counter id: ${counter.id}`);
    if (counterIds.has(counter.id)) fail(`duplicate counter id: ${counter.id}`);
    counterIds.add(counter.id);
    for (const field of ['cat', 'meaning', 'num', 'reading'] as const) {
      if (typeof counter[field] !== 'string' || counter[field].trim() === '') fail(`${counter.id}: empty ${field}`);
    }
    const counterMayBeEmpty =
      counter.cat === '數字（到萬）' ||
      counter.cat === '時間・日' ||
      (counter.cat === '個（～つ）' && counter.num === '十');
    if (counter.counter.trim() === '') {
      if (!counterMayBeEmpty) fail(`${counter.id}: empty counter`);
      else {
        emptyCounterRows.push([
          counter.id, counter.cat, counter.num, counter.counter, counter.reading,
          '來源資料的 counter 欄位為空；此類別本來就以數字本身／無量詞呈現',
          '保留原始資料，不自行填入；已在程式中以「數字＋讀音」顯示',
        ]);
      }
    }
    if (typeof counter.irregular !== 'boolean') fail(`${counter.id}: irregular not boolean`);
  }
  const categories = [...new Set(counters.map((c) => c.cat))];
  if (categories.length !== 16) fail(`expected 16 counter categories, got ${categories.length}`);
  const MAX_IRREGULAR_PER_CATEGORY = 100;
  for (const cat of categories) {
    const items = counters.filter((c) => c.cat === cat);
    if (items.filter((c) => c.irregular).length > MAX_IRREGULAR_PER_CATEGORY) fail(`category ${cat}: too many irregular`);
  }

  // ---------- 對帳 ----------
  const duplicateJP = new Map<string, Word[]>();
  for (const word of words) {
    const key = `${word.jp}\u0000${word.reading}`;
    const list = duplicateJP.get(key) ?? [];
    list.push(word);
    duplicateJP.set(key, list);
  }
  const duplicateJPGroups = [...duplicateJP.entries()].filter(([, list]) => list.length > 1);

  const duplicateZH = new Map<string, Word[]>();
  for (const word of words) {
    const list = duplicateZH.get(word.zh) ?? [];
    list.push(word);
    duplicateZH.set(word.zh, list);
  }
  const duplicateZHGroups = [...duplicateZH.entries()].filter(([, list]) => list.length > 1);

  const posCounts = countValues(rawWords.map((w) => w.pos));
  const stats = {
    words: words.length,
    lessons: new Set(words.map((w) => w.lesson)).size,
    counters: counters.length,
    counterCategories: categories.length,
    posNoun: posCounts.get('名詞') ?? 0,
    posVerb: posCounts.get('動詞') ?? 0,
    posIAdj: posCounts.get('イ形容詞') ?? 0,
    posNaAdj: posCounts.get('ナ形容詞') ?? 0,
    posAdverb: posCounts.get('副詞') ?? 0,
    posPronoun: posCounts.get('代名詞') ?? 0,
    noExample: words.filter((w) => !w.hasExample).length,
    duplicateJPGroups: duplicateJPGroups.length,
    duplicateZHValues: duplicateZHGroups.length,
    kanaOnly: words.filter((w) => w.kanaOnly).length,
  };

  const expected = {
    words: 1119,
    lessons: 18,
    counters: 224,
    counterCategories: 16,
    posNoun: 749,
    posVerb: 176,
    posIAdj: 67,
    posNaAdj: 27,
    posAdverb: 22,
    posPronoun: 18,
    noExample: 402,
    duplicateJPGroups: 16,
    duplicateZHValues: 23,
    kanaOnly: 234,
  } as const;

  const labels: Record<keyof typeof expected, string> = {
    words: '單字筆數',
    lessons: '課數',
    counters: '量詞筆數',
    counterCategories: '量詞類別',
    posNoun: '名詞（拆分前）',
    posVerb: '動詞（拆分前）',
    posIAdj: 'イ形容詞（拆分前）',
    posNaAdj: 'ナ形容詞（拆分前）',
    posAdverb: '副詞（拆分前）',
    posPronoun: '代名詞（拆分前）',
    noExample: '無例句',
    duplicateJPGroups: '(jp, reading) 重複組',
    duplicateZHValues: '重複的中文（值）',
    kanaOnly: 'kanaOnly',
  };

  const reconcileRows = (Object.keys(expected) as (keyof typeof expected)[]).map((key) => {
    const actual = stats[key];
    const ok = actual === expected[key];
    if (!ok) warn(`對帳差異：${labels[key]} 預期 ${expected[key]}，實際 ${actual}`);
    return [labels[key], expected[key], actual, ok ? '一致' : '不一致'];
  });

  // ---------- 人工確認清單 ----------
  // 1. 可疑詞性：動詞但詞形不像動詞
  const suspiciousPosRows: unknown[][] = [];
  for (const raw of rawWords) {
    const id = `L${String(raw.lesson).padStart(2, '0')}-${String(raw.sourceOrderInLesson).padStart(4, '0')}`;
    if (raw.pos.split('／').includes('動詞') && !looksLikeVerb(raw.jp, raw.reading)) {
      suspiciousPosRows.push([
        id, raw.lesson, raw.jp, raw.reading, raw.pos, raw.zh,
        '詞性含「動詞」但詞形不像動詞（非字典形語尾／含符號）',
        '請人工確認詞性；目前不建立動詞類別，也不納入動詞變化',
      ]);
    }
  }
  writeCsv(
    'suspicious_pos.csv',
    ['id', 'lesson', 'jp', 'reading', 'pos', 'zh', 'issue', 'suggestion'],
    suspiciousPosRows,
  );

  // 2. 可疑詞形：斜線、全形括號、重複詞形
  const suspiciousFormRows: unknown[][] = [];
  for (const word of words) {
    const reasons: string[] = [];
    if (word.jp.includes('/') || word.jp.includes('／')) reasons.push('詞形含斜線');
    if (/[（）()]/.test(word.jp)) reasons.push('詞形含括號');
    if (word.jp.includes('～ください～ください')) reasons.push('詞形與讀音疑似重複（～ください～ください）');
    if (reasons.length) {
      suspiciousFormRows.push([
        word.id, word.lesson, word.jp, word.reading, word.zh, word.pos.join('／'),
        reasons.join('；'),
        '保留原資料，請人工確認是否拆分或修正；未自動改動',
      ]);
    }
  }
  writeCsv(
    'suspicious_forms.csv',
    ['id', 'lesson', 'jp', 'reading', 'zh', 'pos', 'issue', 'suggestion'],
    suspiciousFormRows,
  );

  // 3. 重複 (jp, reading)
  const duplicateJPRows: unknown[][] = duplicateJPGroups.map(([key, list], i) => {
    const [jp, reading] = key.split('\u0000');
    return [
      `D-${String(i + 1).padStart(3, '0')}`, jp, reading,
      list.map((w) => w.id).join(' / '),
      list.map((w) => `第${w.lesson}課`).join(' / '),
      list.map((w) => w.zh).join(' / '),
      list.map((w) => w.pos.join('／')).join(' / '),
      '保留全部，不自動去重；出題時同 homographGroup 不互為干擾項',
    ];
  });
  writeCsv(
    'duplicate_homographs.csv',
    ['group', 'jp', 'reading', 'ids', 'lessons', 'zh', 'pos', 'suggestion'],
    duplicateJPRows,
  );

  // 4. 重複中文
  const duplicateZHRows: unknown[][] = duplicateZHGroups.map(([zh, list], i) => [
    `Z-${String(i + 1).padStart(3, '0')}`, zh,
    list.map((w) => w.id).join(' / '),
    list.map((w) => `${w.jp}（${w.reading}）`).join(' / '),
    list.map((w) => `第${w.lesson}課`).join(' / '),
    '保留全部；同 synonymGroup 不互為干擾項，中→日題提供提示並接受同群組答案',
  ]);
  writeCsv(
    'duplicate_synonyms.csv',
    ['group', 'zh', 'ids', 'forms', 'lessons', 'suggestion'],
    duplicateZHRows,
  );

  // 5. 動詞分類
  const verbRows: unknown[][] = [];
  const exceptionSet = new Set(GODAN_RU_EXCEPTIONS);
  for (const word of words) {
    if (!word.verbGroup || !word.verbType) continue;
    const cls = classifyVerb(word.jp, word.reading);
    const isException = exceptionSet.has(word.jp);
    verbRows.push([
      word.id, word.lesson, word.jp, word.reading,
      cls?.verbGroup ?? '', cls?.verbType ?? '', cls?.basis ?? '',
      cls?.confidence ?? '', word.verbGroupSource ?? '',
      isException ? '例外清單，待人工確認' : cls?.confidence === 'low' ? '待確認（二類預設規則）' : '',
    ]);
  }
  writeCsv(
    'verb_groups.csv',
    ['id', 'lesson', 'jp', 'reading', 'auto_group', 'verb_type', 'basis', 'confidence', 'source', 'review_note'],
    verbRows,
  );

  // 6. 量詞易錯
  const counterRows: unknown[][] = rawCounters.map((raw, i) => {
    const judged = judgeCounterIrregular(raw);
    return [
      `C-${String(i + 1).padStart(4, '0')}`, raw.cat, raw.num, raw.counter, raw.reading,
      judged.irregular ? '易錯' : '規則',
      judged.expected ?? '', judged.reasons.join('；'),
    ];
  });
  writeCsv(
    'counter_irregular.csv',
    ['id', 'cat', 'num', 'counter', 'reading', 'judgement', 'expected_reading', 'reason'],
    counterRows,
  );

  writeCsv(
    'empty_counter_fields.csv',
    ['id', 'cat', 'num', 'counter', 'reading', 'issue', 'suggestion'],
    emptyCounterRows,
  );

  // 7. 總覽
  const overrideRows = overrideFile.words.map((o) => [
    o.id, JSON.stringify(o.set), o.reason,
  ]);
  writeCsv('applied_overrides.csv', ['id', 'changes', 'reason'], overrideRows);

  const countByCat = categories.map((cat) => {
    const items = counters.filter((c) => c.cat === cat);
    return [cat, items.length, items.filter((c) => c.irregular).length];
  });

  const md = `# Nihongo Task 資料驗證與對帳報告

- 資料版本：\`${meta.dataVersion}\`
- 驗證時間：由 \`npm run data:validate\` 產生
- 結構錯誤：${errors.length}
- 警告（對帳差異）：${warnings.length}

## 對帳

| 項目 | 預期（使用者提供） | 實際 | 結果 |
|---|---:|---:|---|
${reconcileRows.map((row) => `| ${row[0]} | ${row[1]} | ${row[2]} | ${row[3]} |`).join('\n')}

## 已套用的確定性修正（${overrideRows.length} 筆）

| id | 變更 | 原因 |
|---|---|---|
${overrideRows.map((row) => `| ${row[0]} | \`${row[1]}\` | ${row[2]} |`).join('\n')}

## 量詞類別

| 類別 | 筆數 | 易錯 |
|---|---:|---:|
${countByCat.map((row) => `| ${row[0]} | ${row[1]} | ${row[2]} |`).join('\n')}

## 人工確認清單（資料未自動修改）

- \`data/review/suspicious_pos.csv\`：${suspiciousPosRows.length} 筆，詞性含動詞但詞形不像動詞。
- \`data/review/suspicious_forms.csv\`：${suspiciousFormRows.length} 筆，含斜線／括號／重複詞形等待確認項目。
- \`data/review/duplicate_homographs.csv\`：${duplicateJPGroups.length} 組同 (jp, reading)，全部保留。
- \`data/review/duplicate_synonyms.csv\`：${duplicateZHGroups.length} 個重複中文值，全部保留。
- \`data/review/verb_groups.csv\`：${verbRows.length} 筆動詞自動分類；信心低者與例外清單需人工確認。
- \`data/review/counter_irregular.csv\`：${counterRows.length} 筆量詞易錯判定。
- \`data/review/empty_counter_fields.csv\`：${emptyCounterRows.length} 筆來源 \`counter\` 欄位為空（數字類、日期、十つ），保留原狀。
- \`data/review/applied_overrides.csv\`：${overrideRows.length} 筆已套用修正。

## 對帳差異說明

${warnings.length ? warnings.map((w) => `- ${w}`).join('\n') : '- 無差異，所有數字與使用者提供的一致。'}

## 結構驗證結果

${errors.length ? errors.map((e) => `- ❌ ${e}`).join('\n') : '- ✅ 全部通過（id、必填欄位、詞性允許值、動詞分類、量詞 16 類）。'}

## 備註

- 資料修改只透過 \`data/overrides/words.json\`，本次僅修正「すみません」詞性為感動詞（使用者明確同意）。
- 其餘疑義一律保留原始資料並列入本清單，不自行猜測。
`;

  writeFileSync(join(REVIEW, 'report.md'), md, 'utf8');

  console.log(`validation: ${errors.length} error(s), ${warnings.length} warning(s)`);
  if (warnings.length) console.log(warnings.map((w) => `WARN ${w}`).join('\n'));
  if (errors.length) {
    console.error(errors.map((e) => `ERROR ${e}`).join('\n'));
    process.exit(1);
  }
}

await main();
