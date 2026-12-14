import type { CounterItem, Word } from './types';
import type { Rng } from './random';
import { hiraganaToKatakana, katakanaToHiragana } from './normalize';

/** 通用：從候選中取分數最高的前 N 名，再隨機抽 need 個。 */
function topThenSample<T>(candidates: T[], score: (item: T) => number, need: number, rng: Rng): T[] {
  const scored = candidates.map((item) => ({ item, score: score(item) }));
  scored.sort((a, b) => b.score - a.score || 0);
  const top = scored.slice(0, Math.max(12, need)).map((entry) => entry.item);
  return rng.sample(top, need);
}

export interface WordPoolContext {
  words: readonly Word[];
  maxLesson: number;
  rng: Rng;
}

function sameHomograph(a: Word, b: Word): boolean {
  return a.homographGroup !== null && a.homographGroup === b.homographGroup;
}

function sameSynonym(a: Word, b: Word): boolean {
  return a.synonymGroup !== null && a.synonymGroup === b.synonymGroup;
}

/**
 * 日→中的干擾項（中文意思）。
 * 1. 候選池：課數 ≤ 範圍最大課；不足放寬到全部。
 * 2. 排除：同 id、同 homographGroup、同 synonymGroup、與正解 zh 相同者。
 * 3. 評分：同主詞性 +3、同課 +2、zh 字數差 ≤1 +1。取前 12 隨機抽 3。
 */
export function pickZhDistractors(answer: Word, ctx: WordPoolContext, need = 3): string[] {
  const levelOne = ctx.words.filter((word) => word.lesson <= ctx.maxLesson);
  const levels = [levelOne, ctx.words];

  const exclusion = (word: Word) =>
    word.id !== answer.id &&
    !sameHomograph(answer, word) &&
    !sameSynonym(answer, word) &&
    word.zh !== answer.zh;

  const scoring = (word: Word) =>
    ((word.pos[0] === answer.pos[0] ? 3 : 0) +
      (word.lesson === answer.lesson ? 2 : 0) +
      (Math.abs([...word.zh].length - [...answer.zh].length) <= 1 ? 1 : 0)) *
      100 +
    (word.pos[0] === answer.pos[0] ? 10 : 0) +
    (word.lesson === answer.lesson ? 1 : 0);

  for (const level of levels) {
    const pool = level.filter(exclusion);
    const distinct = new Map<string, Word>();
    for (const word of pool) if (!distinct.has(word.zh)) distinct.set(word.zh, word);
    const unique = [...distinct.values()];
    if (unique.length >= need) {
      return topThenSample(unique, scoring, need, ctx.rng).map((word) => word.zh);
    }
  }
  // 最終放寬：允許同 homograph／synonym 以外的一切，只要求文字不同
  const fallback = new Map<string, Word>();
  for (const word of ctx.words) {
    if (word.id === answer.id) continue;
    if (word.zh === answer.zh) continue;
    if (!fallback.has(word.zh)) fallback.set(word.zh, word);
  }
  return topThenSample([...fallback.values()], scoring, need, ctx.rng).map((word) => word.zh);
}

/** 中→日的干擾項（回傳單字本身，以便判定同群組是否也算正解）。 */
export function pickJpDistractors(answer: Word, ctx: WordPoolContext, need = 3): Word[] {
  const levelOne = ctx.words.filter((word) => word.lesson <= ctx.maxLesson);
  const levels = [levelOne, ctx.words];
  const exclusion = (word: Word) =>
    word.id !== answer.id &&
    !sameHomograph(answer, word) &&
    !sameSynonym(answer, word) &&
    word.jp !== answer.jp &&
    word.reading !== answer.reading;
  const scoring = (word: Word) =>
    ((word.pos[0] === answer.pos[0] ? 3 : 0) +
      (word.lesson === answer.lesson ? 2 : 0) +
      (Math.abs([...word.jp].length - [...answer.jp].length) <= 1 ? 1 : 0)) *
      100 +
    (word.pos[0] === answer.pos[0] ? 10 : 0) +
    (word.lesson === answer.lesson ? 1 : 0);

  for (const level of levels) {
    const pool = level.filter(exclusion);
    const distinct = new Map<string, Word>();
    for (const word of pool) if (!distinct.has(word.jp)) distinct.set(word.jp, word);
    const unique = [...distinct.values()];
    if (unique.length >= need) return topThenSample(unique, scoring, need, ctx.rng);
  }
  const fallback = new Map<string, Word>();
  for (const word of ctx.words) {
    if (word.id === answer.id) continue;
    if (word.jp === answer.jp) continue;
    if (word.zh === answer.zh) continue;
    if (!fallback.has(word.jp)) fallback.set(word.jp, word);
  }
  return topThenSample([...fallback.values()], scoring, need, ctx.rng);
}

const KANA_RE = /^[ぁ-ゖァ-ヺー]+$/;
const SMALL_KANA = new Set([...'ぁぃぅぇぉっゃゅょゎゕゖ']);

export function isValidKanaSequence(text: string): boolean {
  if (!KANA_RE.test(text)) return false;
  if (text.length === 0) return false;
  if (SMALL_KANA.has(text[0]!) || text[0] === 'ー') return false;
  if (text === 'ー') return false;
  return true;
}

const VOICE_MAP: Record<string, string> = {
  か: 'が', き: 'ぎ', く: 'ぐ', け: 'げ', こ: 'ご',
  さ: 'ざ', し: 'じ', す: 'ず', せ: 'ぜ', そ: 'ぞ',
  た: 'だ', ち: 'ぢ', つ: 'づ', て: 'で', と: 'ど',
  は: 'ば', ひ: 'び', ふ: 'ぶ', へ: 'べ', ほ: 'ぼ',
};
const SEMI_MAP: Record<string, string> = { は: 'ぱ', ひ: 'ぴ', ふ: 'ぷ', へ: 'ぺ', ほ: 'ぽ' };
const O_DAN: Record<string, string> = { お: 'おう', こ: 'こう', そ: 'そう', と: 'とう', の: 'のう', も: 'もう', よ: 'よう', ろ: 'ろう', ほ: 'ほう', ぼ: 'ぼう', ぽ: 'ぽう', ど: 'どう', ご: 'ごう', ぞ: 'ぞう', じょ: 'じょう', きょ: 'きょう', しょ: 'しょう', ちょ: 'ちょう', にょ: 'にょう', りょ: 'りょう', みょ: 'みょう', ひょ: 'ひょう', ぎょ: 'ぎょう', びょ: 'びょう', ぴょ: 'ぴょう' };
const YOUON: Record<string, string> = { き: 'きょ', し: 'しょ', ち: 'ちょ', に: 'にょ', ひ: 'ひょ', み: 'みょ', り: 'りょ', ぎ: 'ぎょ', じ: 'じょ', び: 'びょ', ぴ: 'ぴょ' };

/** 讀音變形候選（長音增減、促音增減、清濁半濁互換、拗音變化）。 */
export function mutateReading(reading: string): string[] {
  const allKatakana = /^[ァ-ヺー]+$/.test(reading);
  const base = allKatakana ? katakanaToHiragana(reading) : katakanaToHiragana(reading);
  const out = new Set<string>();
  const chars = [...base];

  // 促音增減
  if (chars.includes('っ')) {
    const index = chars.indexOf('っ');
    out.add([...chars.slice(0, index), ...chars.slice(index + 1)].join(''));
    out.add([...chars.slice(0, index), 'っ', ...chars.slice(index + 1)].join(''));
  } else if (chars.length >= 2) {
    out.add([chars[0]!, 'っ', ...chars.slice(1)].join(''));
    out.add(base + 'っ');
  }

  // 清濁／半濁互換
  chars.forEach((ch, index) => {
    const voiced = VOICE_MAP[ch];
    const semi = SEMI_MAP[ch];
    for (const replacement of [voiced, semi]) {
      if (!replacement) continue;
      const next = [...chars];
      next[index] = replacement;
      out.add(next.join(''));
    }
    if (ch === 'が') out.add([...chars.slice(0, index), 'か', ...chars.slice(index + 1)].join(''));
    if (ch === 'ぱ') out.add([...chars.slice(0, index), 'は', ...chars.slice(index + 1)].join(''));
    if (ch === 'ば') out.add([...chars.slice(0, index), 'は', ...chars.slice(index + 1)].join(''));
    if (ch === 'ぢ') out.add([...chars.slice(0, index), 'ち', ...chars.slice(index + 1)].join(''));
    if (ch === 'づ') out.add([...chars.slice(0, index), 'つ', ...chars.slice(index + 1)].join(''));
    if (ch === 'じ') out.add([...chars.slice(0, index), 'し', ...chars.slice(index + 1)].join(''));
    if (ch === 'ず') out.add([...chars.slice(0, index), 'す', ...chars.slice(index + 1)].join(''));
  });

  // 長音增減（お段＋う）
  if (base.includes('う')) {
    const index = base.lastIndexOf('う');
    const before = base[index - 1];
    if (before && O_DAN[before] === before + 'う') out.add(base.slice(0, index) + base.slice(index + 1));
  }
  const last = chars[chars.length - 1];
  if (last && O_DAN[last]) out.add(base + 'う');
  if (last && /[あいうえお]/.test(last)) out.add(base + 'ー');
  if (base.includes('ー')) out.add(base.replace('ー', ''));

  // 拗音變化
  for (const [plain, youon] of Object.entries(YOUON)) {
    if (base.includes(youon)) out.add(base.replace(youon, plain));
    if (base.includes(plain) && !base.includes(youon)) out.add(base.replace(plain, youon));
  }

  return [...out].map((value) => (allKatakana ? hiraganaToKatakana(value) : value));
}

/**
 * 讀音題干擾項。至少 2 個來自變形，不足再用相同長度的其他單字讀音補。
 * 變形結果必須：≠ 正解、≠ 同漢字其他有效讀音、不以小假名或「ー」開頭、為合法假名序列。
 */
export function pickReadingDistractors(answer: Word, ctx: WordPoolContext, need = 3): string[] {
  const otherReadings = new Set(
    ctx.words.filter((word) => word.jp === answer.jp && word.reading !== answer.reading).map((word) => word.reading),
  );
  const valid = (text: string) =>
    text !== answer.reading && !otherReadings.has(text) && isValidKanaSequence(text);

  const mutations = mutateReading(answer.reading).filter(valid).filter((text, index, arr) => arr.indexOf(text) === index);
  const picked = mutations.slice(0, need);
  if (picked.length >= need) return ctx.rng.sample(picked, need);

  const pool = ctx.words.filter(
    (word) =>
      word.id !== answer.id &&
      word.jp !== answer.jp &&
      word.reading !== answer.reading &&
      !sameHomograph(answer, word) &&
      [...word.reading].length === [...answer.reading].length &&
      KANA_RE.test(word.reading),
  );
  const seen = new Set(picked);
  const extras: string[] = [];
  for (const word of ctx.rng.shuffle(pool)) {
    if (seen.has(word.reading)) continue;
    seen.add(word.reading);
    extras.push(word.reading);
    if (picked.length + extras.length >= need) break;
  }
  const combined = [...picked, ...extras].slice(0, need);
  if (combined.length >= need) return ctx.rng.shuffle(combined);

  // 最終放寬：不限制長度
  const wide = new Map<string, string>();
  for (const word of ctx.words) {
    if (word.id === answer.id || word.reading === answer.reading) continue;
    if (seen.has(word.reading)) continue;
    wide.set(word.reading, word.reading);
  }
  return ctx.rng.shuffle([...picked, ...wide.keys()]).slice(0, need);
}

function moraCount(reading: string): number {
  let count = 0;
  for (const ch of reading) {
    if (SMALL_KANA.has(ch) && ch !== 'っ') continue;
    count += 1;
  }
  return count;
}

export function editDistance(a: string, b: string): number {
  const left = [...a];
  const right = [...b];
  const dp = Array.from({ length: left.length + 1 }, () => new Array<number>(right.length + 1).fill(0));
  for (let i = 0; i <= left.length; i += 1) dp[i]![0] = i;
  for (let j = 0; j <= right.length; j += 1) dp[0]![j] = j;
  for (let i = 1; i <= left.length; i += 1) {
    for (let j = 1; j <= right.length; j += 1) {
      const cost = left[i - 1] === right[j - 1] ? 0 : 1;
      dp[i]![j] = Math.min(dp[i - 1]![j]! + 1, dp[i]![j - 1]! + 1, dp[i - 1]![j - 1]! + cost);
    }
  }
  return dp[left.length]![right.length]!;
}

/** 聽音選字干擾項：讀音相近者優先（拍數 ±1、編輯距離 ≤ 2）。 */
export function pickListenFormDistractors(answer: Word, ctx: WordPoolContext, need = 3): Word[] {
  const levelOne = ctx.words.filter((word) => word.lesson <= ctx.maxLesson);
  const levels = [levelOne, ctx.words];
  const exclusion = (word: Word) =>
    word.id !== answer.id &&
    !sameHomograph(answer, word) &&
    !sameSynonym(answer, word) &&
    word.jp !== answer.jp &&
    word.reading !== answer.reading;
  const perfect = (word: Word) =>
    Math.abs(moraCount(word.reading) - moraCount(answer.reading)) <= 1;
  const near = (word: Word) => editDistance(word.reading, answer.reading) <= 2;
  const scoring = (word: Word) =>
    ((perfect(word) ? 4 : 0) + (near(word) ? 3 : 0) + (word.pos[0] === answer.pos[0] ? 1 : 0)) * 100 +
    (near(word) ? 10 : 0) +
    (word.lesson === answer.lesson ? 1 : 0);

  for (const level of levels) {
    const pool = level.filter(exclusion);
    const distinct = new Map<string, Word>();
    for (const word of pool) if (!distinct.has(word.jp)) distinct.set(word.jp, word);
    const unique = [...distinct.values()];
    if (unique.length >= need) return topThenSample(unique, scoring, need, ctx.rng);
  }
  const fallback = new Map<string, Word>();
  for (const word of ctx.words) {
    if (word.id === answer.id || word.jp === answer.jp) continue;
    if (!fallback.has(word.jp)) fallback.set(word.jp, word);
  }
  return topThenSample([...fallback.values()], scoring, need, ctx.rng);
}

/** 移植 Notebook counter_distractors（促音增減、清濁半濁互換、補足）。 */
export function counterDistractors(answer: string): string[] {
  const result: string[] = [];
  const add = (value: string) => {
    if (value && value !== answer && !result.includes(value)) result.push(value);
  };

  if (answer.includes('っ')) add(answer.replace('っ', ''));
  else if (answer.length >= 2) add(answer[0] + 'っ' + answer.slice(1));

  const groups: [string, string, string][] = [
    ['は', 'ば', 'ぱ'], ['ひ', 'び', 'ぴ'], ['ふ', 'ぶ', 'ぷ'], ['へ', 'べ', 'ぺ'], ['ほ', 'ぼ', 'ぽ'],
  ];
  for (const group of groups) {
    for (const sound of group) {
      if (answer.includes(sound)) {
        for (const replacement of group) if (replacement !== sound) add(answer.replace(sound, replacement));
      }
    }
  }

  if (result.length < 3) add(answer + 'っ');
  if (result.length < 3) add(answer + 'ー');
  if (result.length < 3 && answer.length > 2) add(answer.slice(0, -1));

  return result.slice(0, 3);
}

/** 量詞讀音干擾項：先移植規則，不足時補同類別其他讀音，最後放寬到全量詞。 */
export function pickCounterDistractors(
  answer: CounterItem,
  pool: readonly CounterItem[],
  allCounters: readonly CounterItem[],
  need = 3,
  rng: Rng,
): string[] {
  const out = counterDistractors(answer.reading);
  const used = new Set([answer.reading, ...out]);
  const fill = (source: readonly CounterItem[]) => {
    const candidates = source
      .filter((item) => !used.has(item.reading) && item.reading !== answer.reading)
      .map((item) => item.reading);
    for (const value of rng.shuffle([...new Set(candidates)])) {
      if (out.length >= need) return;
      used.add(value);
      out.push(value);
    }
  };
  fill(pool);
  if (out.length < need) fill(allCounters);
  return out.slice(0, need);
}

export function moraCountOf(reading: string): number {
  return moraCount(reading);
}
