import type { Word } from './types';

/** 平假名 → 片假名。 */
export function hiraganaToKatakana(text: string): string {
  let out = '';
  for (const ch of text) {
    const code = ch.codePointAt(0)!;
    if (code >= 0x3041 && code <= 0x3096) out += String.fromCodePoint(code + 0x60);
    else out += ch;
  }
  return out;
}

/** 片假名 → 平假名（涵蓋長音符以外的通用範圍）。 */
export function katakanaToHiragana(text: string): string {
  let out = '';
  for (const ch of text) {
    const code = ch.codePointAt(0)!;
    if (code >= 0x30a1 && code <= 0x30f6) out += String.fromCodePoint(code - 0x60);
    else out += ch;
  }
  return out;
}

const PAREN_PAIRS: [string, string][] = [
  ['（', '）'],
  ['(', ')'],
];

/** 產生一個詞形所有可接受的寫法（含全形括號可有可無、斜線拆分）。 */
export function expandForms(text: string): string[] {
  const out = new Set<string>();
  const queue = [text];
  const seen = new Set<string>();
  while (queue.length) {
    const current = queue.pop()!;
    if (seen.has(current)) continue;
    seen.add(current);
    out.add(current);
    for (const [open, close] of PAREN_PAIRS) {
      const start = current.indexOf(open);
      if (start === -1) continue;
      const end = current.indexOf(close, start + 1);
      if (end === -1) continue;
      const inner = current.slice(start + 1, end);
      // 去掉整個括號（含內容）與只去掉括號字元兩種都接受
      queue.push(current.slice(0, start) + current.slice(end + 1));
      queue.push(current.slice(0, start) + inner + current.slice(end + 1));
    }
    // 斜線拆分
    const parts = current.split(/[／/]/);
    if (parts.length > 1) for (const part of parts) queue.push(part);
  }
  return [...out];
}

/** 正規化單一寫法：NFKC、去空白、片假名轉平假名、去「～」「〜」、去括號字元。 */
export function normalizeAnswer(text: string): string {
  return katakanaToHiragana(
    text
      .normalize('NFKC')
      .replace(/[\s\u3000]+/g, '')
      .replace(/[～〜~]/g, '')
      .replace(/[（）()]/g, ''),
  );
}

/** 一個詞形可接受的正規化答案集合。 */
export function acceptedForms(text: string): string[] {
  const set = new Set<string>();
  for (const form of expandForms(text)) {
    const normalized = normalizeAnswer(form);
    if (normalized) set.add(normalized);
  }
  return [...set];
}

export interface MatchResult {
  correct: boolean;
  matched: string | null;
  usedSynonym: boolean;
}

/** 比對使用者輸入與單字（jp / reading 任一個，含同義詞群組）。 */
export function matchWordInput(
  input: string,
  word: Pick<Word, 'jp' | 'reading'>,
  synonyms: Pick<Word, 'jp' | 'reading'>[] = [],
): MatchResult {
  const normalizedInput = acceptedForms(input);
  if (normalizedInput.length === 0) return { correct: false, matched: null, usedSynonym: false };
  const own = new Set([...acceptedForms(word.jp), ...acceptedForms(word.reading)]);
  for (const candidate of normalizedInput) {
    if (own.has(candidate)) return { correct: true, matched: candidate, usedSynonym: false };
  }
  for (const synonym of synonyms) {
    const set = new Set([...acceptedForms(synonym.jp), ...acceptedForms(synonym.reading)]);
    for (const candidate of normalizedInput) {
      if (set.has(candidate)) return { correct: true, matched: candidate, usedSynonym: true };
    }
  }
  return { correct: false, matched: null, usedSynonym: false };
}

/** 比對聽寫輸入與讀音。 */
export function matchReadingInput(input: string, reading: string): MatchResult {
  const normalizedInput = acceptedForms(input);
  const target = new Set(acceptedForms(reading));
  for (const candidate of normalizedInput) {
    if (target.has(candidate)) return { correct: true, matched: candidate, usedSynonym: false };
  }
  return { correct: false, matched: null, usedSynonym: false };
}

/** 中→日「同群組也判對」時的提示文字。 */
export function synonymHintText(word: Word, other: Word): string {
  return `另一個也是「${word.zh}」：${other.jp}`;
}
