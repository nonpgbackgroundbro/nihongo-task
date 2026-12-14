/**
 * 將 data/raw 的原始資料轉成 public/data 的靜態資料。
 * 機器產生；所有人工修正都放在 data/overrides/words.json。
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { POS_VALUES, type CounterItem, type Pos, type Word, type VerbType } from '../src/domain/types.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RAW = join(ROOT, 'data', 'raw');
const OVERRIDES = join(ROOT, 'data', 'overrides');
const OUT = join(ROOT, 'public', 'data');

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

interface WordOverride {
  id: string;
  set: Partial<Pick<Word, 'lesson' | 'jp' | 'reading' | 'zh' | 'pos' | 'example' | 'exampleZh'>>;
  reason: string;
}

interface OverrideFile {
  words: WordOverride[];
}

/** 讀音像二類、但實際上是一類的動詞（內建例外清單）。 */
export const GODAN_RU_EXCEPTIONS = [
  '帰る', '入る', '走る', '切る', '知る', '減る', '要る', '限る', '焦る',
  '蹴る', '握る', '滑る', '散る', '照る', '練る', '混じる', '茂る', '湿る',
  '覆る', '罵る', '捻る', '陥る', '蘇る', '遮る', '参る', '滞る', '濁る',
  '契る', '滅る', '生る', '陥る', '甦る', '交る', '交じる',
];

/** 五十音「い段」「え段」的平假名（用於判斷二類動詞）。 */
const I_E_DAN = new Set(
  [...'いきしちにひみりぎじぢびぴえけせてねへめれげぜでべぺ'].values(),
);

function splitPos(pos: string | string[]): Pos[] {
  if (Array.isArray(pos)) return pos as Pos[];
  return pos
    .split('／')
    .map((part) => part.trim())
    .filter(Boolean) as Pos[];
}

function isBoundForm(jp: string): boolean {
  return jp.includes('～') || jp.includes('〜');
}

/** 詞形是否真的像動詞（字典形結尾）。 */
export function looksLikeVerb(jp: string, reading: string): boolean {
  if (isBoundForm(jp)) return false;
  if (/[／/（）()]/.test(jp)) return false;
  if (!/^[ぁ-んァ-ヶ一-龯々ー]+$/.test(reading)) return false;
  return /[うくぐすつぬぶむる]$/.test(reading);
}

export interface VerbClassification {
  verbGroup: 1 | 2 | 3 | null;
  verbType: VerbType | null;
  confidence: 'high' | 'low';
  basis: string;
}

export function classifyVerb(jp: string, reading: string): VerbClassification | null {
  if (!looksLikeVerb(jp, reading)) return null;

  if (reading.endsWith('する')) {
    return { verbGroup: 3, verbType: 'suru-compound', confidence: 'high', basis: '以「する」結尾' };
  }
  if (reading === 'くる' || (jp.includes('来') && reading.endsWith('くる'))) {
    return { verbGroup: 3, verbType: 'kuru-compound', confidence: 'high', basis: '「来る／くる」及其複合' };
  }
  if (GODAN_RU_EXCEPTIONS.includes(jp)) {
    return { verbGroup: 1, verbType: 'godan', confidence: 'high', basis: '內建例外清單：讀音像二類但實為一類' };
  }
  if (reading.endsWith('る') && reading.length >= 2) {
    const prev = reading[reading.length - 2] ?? '';
    if (I_E_DAN.has(prev)) {
      return {
        verbGroup: 2,
        verbType: 'ichidan',
        confidence: 'low',
        basis: `倒數第二音「${prev}」為い／え段，預設二類（待人工確認）`,
      };
    }
  }
  return { verbGroup: 1, verbType: 'godan', confidence: 'high', basis: '語尾不符合二類／三類規則，預設一類' };
}

/** 數字（阿拉伯）轉換算用漢字。 */
function numToKanji(n: number): string {
  if (n < 10) return ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'][n] ?? '';
  if (n < 20) return '十' + (n % 10 === 0 ? '' : numToKanji(n % 10));
  if (n < 100) return numToKanji(Math.floor(n / 10)) + '十' + (n % 10 === 0 ? '' : numToKanji(n % 10));
  if (n < 1000) return numToKanji(Math.floor(n / 100)) + '百' + (n % 100 === 0 ? '' : numToKanji(n % 100));
  if (n < 10000) return numToKanji(Math.floor(n / 1000)) + '千' + (n % 1000 === 0 ? '' : numToKanji(n % 1000));
  return numToKanji(Math.floor(n / 10000)) + '万' + (n % 10000 === 0 ? '' : numToKanji(n % 10000));
}

const NUM_READING: Record<string, string> = {
  一: 'いち', 二: 'に', 三: 'さん', 四: 'よん', 五: 'ご', 六: 'ろく', 七: 'なな', 八: 'はち', 九: 'きゅう',
};

/** 依「數字＋量詞」的規則讀法產生預期讀音（不含音便）。 */
function expectedNumberReading(num: string): string | null {
  if (num === '何') return 'なん';
  let n: number | null = null;
  if (/^[0-9]+$/.test(num)) n = Number(num);
  else if (/^[一二三四五六七八九十百千万]+$/.test(num)) {
    // 以漢字數字解析
    let total = 0;
    let section = 0;
    let current = 0;
    for (const ch of num) {
      if ('一二三四五六七八九'.includes(ch)) current = '一二三四五六七八九'.indexOf(ch) + 1;
      else if (ch === '十') { section += (current || 1) * 10; current = 0; }
      else if (ch === '百') { section += (current || 1) * 100; current = 0; }
      else if (ch === '千') { section += (current || 1) * 1000; current = 0; }
      else if (ch === '万') { total += (section + current) * 10000; section = 0; current = 0; }
    }
    n = total + section + current;
  }
  if (n === null) return null;
  if (n <= 0) return null;
  const rd = (x: number) => NUM_READING[numToKanji(x)] ?? '';
  if (n <= 10) return n === 10 ? 'じゅう' : rd(n);
  if (n < 20) return 'じゅう' + rd(n % 10);
  if (n < 100) return rd(Math.floor(n / 10)) + 'じゅう' + (n % 10 ? rd(n % 10) : '');
  if (n < 1000) return rd(Math.floor(n / 100)) + 'ひゃく' + (n % 100 ? (expectedNumberReading(numToKanji(n % 100)) ?? '') : '');
  if (n < 10000) return rd(Math.floor(n / 1000)) + 'せん' + (n % 1000 ? (expectedNumberReading(numToKanji(n % 1000)) ?? '') : '');
  return rd(Math.floor(n / 10000)) + 'まん' + (n % 10000 ? (expectedNumberReading(numToKanji(n % 10000)) ?? '') : '');
}

const COUNTER_SUFFIX: Record<string, string> = {
  '個（～つ）': 'つ',
  '個（～個）': 'こ',
  '人數（～人）': 'にん',
  '人數（～名）': 'めい',
  '時間・小時': 'じ',
  '時間・分鐘': 'ふん',
  '時間・日': 'にち',
  '時間・月': 'かげつ',
  '時間・年': 'ねん',
  '歲': 'さい',
  '張、條': 'まい',
  '本': 'さつ',
  '枝、瓶': 'ほん',
  '杯': 'はい',
  '樓、層': 'かい',
  '數字（到萬）': '',
};

/** 常見且被教材接受的別讀（不視為易錯）。 */
const ACCEPTED_VARIANTS: Record<string, string[]> = {
  四: ['し'],
  七: ['しち'],
  九: ['く'],
  十七: ['じゅうしち'],
};

function expectedCounterReading(item: RawCounter): string | null {
  const isDay = item.cat === '時間・日';
  const numText = isDay ? item.num.replace(/日$/, '') : item.num;
  if (numText === '何') {
    const suffix = COUNTER_SUFFIX[item.cat];
    if (item.cat === '個（～つ）') return 'いくつ';
    return suffix ? 'なん' + suffix : null;
  }
  const base = expectedNumberReading(numText);
  if (!base) return null;
  if (item.cat === '數字（到萬）') return base;
  const suffix = COUNTER_SUFFIX[item.cat];
  if (suffix === undefined) return null;
  if (item.cat === '個（～つ）') {
    // つ系列是固有讀法，無法用漢音規則推導
    return base + 'つ';
  }
  return base + suffix;
}

function expectedCounterReadingAlternatives(item: RawCounter): string[] {
  const alts: string[] = [];
  const isDay = item.cat === '時間・日';
  const numText = isDay ? item.num.replace(/日$/, '') : item.num;
  const numAlt = ACCEPTED_VARIANTS[numText];
  if (!numAlt) return alts;
  const suffix = COUNTER_SUFFIX[item.cat] ?? '';
  if (item.cat === '個（～つ）') return alts;
  for (const alt of numAlt) alts.push(alt + suffix);
  return alts;
}

export interface CounterIrregularResult {
  irregular: boolean;
  expected: string | null;
  reasons: string[];
}

export function judgeCounterIrregular(item: RawCounter): CounterIrregularResult {
  const expected = expectedCounterReading(item);
  const alternatives = expectedCounterReadingAlternatives(item);
  const reasons: string[] = [];
  if (!expected) return { irregular: false, expected, reasons: ['無法推導規則讀音，保守標為不易錯'] };
  if (item.reading === expected || alternatives.includes(item.reading)) {
    return { irregular: false, expected, reasons: [] };
  }
  if (item.reading.includes('っ')) reasons.push('促音變化');
  if (/[ぱぴぷぺぽ]/.test(item.reading)) reasons.push('半濁音變化');
  if (/[がぎぐげござじずぜぞだぢづでど]/.test(item.reading)) reasons.push('濁音／連濁變化');
  if (item.cat === '個（～つ）') reasons.push('つ系列固有讀法（非漢音規則）');
  if (item.cat === '時間・日') reasons.push('日期特殊讀法');
  if (item.num.startsWith('二十') && item.cat === '時間・日') reasons.push('二十日特殊讀法「はつか」');
  if (/[しち]/.test(item.reading) && /[なな]/.test(expected)) reasons.push('七讀「しち」');
  if (/よじ|くじ/.test(item.reading)) reasons.push('時刻特殊讀法');
  if (reasons.length === 0) reasons.push(`與規則讀音「${expected}」不同`);
  return { irregular: true, expected, reasons };
}

function main() {
  const rawWords = JSON.parse(readFileSync(join(RAW, 'words.raw.json'), 'utf8')) as RawWord[];
  const rawCounters = JSON.parse(readFileSync(join(RAW, 'counters.raw.json'), 'utf8')) as RawCounter[];

  const overridesPath = join(OVERRIDES, 'words.json');
  const overrideFile: OverrideFile = existsSync(overridesPath)
    ? (JSON.parse(readFileSync(overridesPath, 'utf8')) as OverrideFile)
    : { words: [] };
  const overrideById = new Map(overrideFile.words.map((o) => [o.id, o]));

  const words: Word[] = rawWords.map((raw) => {
    const id = `L${String(raw.lesson).padStart(2, '0')}-${String(raw.sourceOrderInLesson).padStart(4, '0')}`;
    const override = overrideById.get(id);
    const merged = { ...raw, ...(override?.set ?? {}) };
    const pos = splitPos(merged.pos as string | string[]);
    const verb = pos.includes('動詞') ? classifyVerb(merged.jp, merged.reading) : null;
    return {
      id,
      lesson: merged.lesson,
      jp: merged.jp,
      reading: merged.reading,
      zh: merged.zh,
      pos,
      example: merged.example,
      exampleZh: merged.exampleZh,
      hasExample: merged.example.trim().length > 0,
      kanaOnly: merged.jp === merged.reading,
      boundForm: isBoundForm(merged.jp),
      verbGroup: verb?.verbGroup ?? null,
      verbType: verb?.verbType ?? null,
      verbGroupSource: verb ? (override?.set.pos ? 'override' : 'auto') : null,
      homographGroup: null,
      synonymGroup: null,
    };
  });

  const usedOverrideIds = new Set(overrideFile.words.map((o) => o.id));
  for (const id of usedOverrideIds) {
    if (!words.some((w) => w.id === id)) {
      throw new Error(`override references unknown word id: ${id}`);
    }
  }

  // homographGroup：(jp, reading) 相同的所有資料（保留全部）
  const homographMap = new Map<string, string[]>();
  for (const w of words) {
    const key = `${w.jp}\u0000${w.reading}`;
    const list = homographMap.get(key) ?? [];
    list.push(w.id);
    homographMap.set(key, list);
  }
  const homographGroups = [...homographMap.values()].filter((ids) => ids.length > 1);
  homographGroups.sort((a, b) => words.findIndex((w) => w.id === a[0]) - words.findIndex((w) => w.id === b[0]));
  homographGroups.forEach((ids, i) => {
    const gid = `H-${String(i + 1).padStart(3, '0')}`;
    for (const id of ids) {
      const w = words.find((item) => item.id === id)!;
      w.homographGroup = gid;
    }
  });

  // synonymGroup：zh 完全相同的所有資料
  const synonymMap = new Map<string, string[]>();
  for (const w of words) {
    const list = synonymMap.get(w.zh) ?? [];
    list.push(w.id);
    synonymMap.set(w.zh, list);
  }
  const synonymGroups = [...synonymMap.values()].filter((ids) => ids.length > 1);
  synonymGroups.sort((a, b) => words.findIndex((w) => w.id === a[0]) - words.findIndex((w) => w.id === b[0]));
  synonymGroups.forEach((ids, i) => {
    const gid = `S-${String(i + 1).padStart(3, '0')}`;
    for (const id of ids) {
      const w = words.find((item) => item.id === id)!;
      w.synonymGroup = gid;
    }
  });

  const counters: CounterItem[] = rawCounters.map((raw, i) => {
    const judged = judgeCounterIrregular(raw);
    return {
      id: `C-${String(i + 1).padStart(4, '0')}`,
      cat: raw.cat,
      counter: raw.counter,
      meaning: raw.meaning,
      num: raw.num,
      reading: raw.reading,
      irregular: judged.irregular,
    };
  });

  const allowed = new Set<string>(POS_VALUES);
  const invalidPos = words.filter((w) => w.pos.some((p) => !allowed.has(p)));
  if (invalidPos.length) {
    throw new Error(`invalid pos: ${invalidPos.map((w) => `${w.id}:${w.pos.join('／')}`).join(', ')}`);
  }

  const wordsJson = JSON.stringify(words);
  const countersJson = JSON.stringify(counters);
  const dataVersion = createHash('sha256').update(wordsJson).update(countersJson).digest('hex').slice(0, 12);

  const posBeforeSplit: Record<string, number> = {};
  for (const raw of rawWords) {
    posBeforeSplit[raw.pos] = (posBeforeSplit[raw.pos] ?? 0) + 1;
  }

  const meta = {
    schemaVersion: 1,
    dataVersion,
    source: 'source/日文單字複習_Colab專案.ipynb',
    counts: {
      words: words.length,
      counters: counters.length,
      lessons: new Set(words.map((w) => w.lesson)).size,
      counterCategories: new Set(counters.map((c) => c.cat)).size,
    },
    stats: {
      posBeforeSplit,
      noExample: words.filter((w) => !w.hasExample).length,
      kanaOnly: words.filter((w) => w.kanaOnly).length,
      homographGroups: homographGroups.length,
      synonymGroups: synonymGroups.length,
    },
  };

  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, 'words.json'), wordsJson + '\n');
  writeFileSync(join(OUT, 'counters.json'), countersJson + '\n');
  writeFileSync(join(OUT, 'data-meta.json'), JSON.stringify(meta, null, 2) + '\n');
  console.log(`built ${words.length} words / ${counters.length} counters, dataVersion=${dataVersion}`);
  console.log(`homograph groups=${homographGroups.length}, synonym groups=${synonymGroups.length}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main();
}
