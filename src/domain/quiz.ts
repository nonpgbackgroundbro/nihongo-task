import type { CounterItem, ItemType, Word } from './types';
import { acceptedForms, normalizeAnswer } from './normalize';
import { createRng, type Rng } from './random';
import { itemKey, weightsFor, type AttemptStat } from './weights';
import {
  pickCounterDistractors,
  pickJpDistractors,
  pickListenFormDistractors,
  pickReadingDistractors,
  pickZhDistractors,
} from './distractors';

export type QuizMode =
  | 'jp2zh'
  | 'zh2jp'
  | 'reading'
  | 'listen'
  | 'dictation'
  | 'counter-read'
  | 'counter-listen-num'
  | 'counter-form';

export type ErrorType = 'meaning' | 'reading' | 'listening' | 'counter';

export const QUIZ_MODES: { mode: QuizMode; label: string; description: string; itemType: ItemType }[] = [
  { mode: 'jp2zh', label: '日→中', description: '看日文選中文意思', itemType: 'word' },
  { mode: 'zh2jp', label: '中→日', description: '看中文選日文', itemType: 'word' },
  { mode: 'reading', label: '讀音', description: '看漢字選讀音', itemType: 'word' },
  { mode: 'listen', label: '聽音選字', description: '聽發音選日文', itemType: 'word' },
  { mode: 'dictation', label: '聽寫', description: '聽發音輸入假名', itemType: 'word' },
  { mode: 'counter-read', label: '量詞讀音', description: '看「三本」選讀音', itemType: 'counter' },
  { mode: 'counter-listen-num', label: '聽音選數字', description: '聽讀音選寫法', itemType: 'counter' },
  { mode: 'counter-form', label: '看讀音選寫法', description: '看假名選「三本」', itemType: 'counter' },
];

export function modeErrorType(mode: QuizMode): ErrorType {
  switch (mode) {
    case 'jp2zh':
    case 'zh2jp':
      return 'meaning';
    case 'reading':
      return 'reading';
    case 'listen':
    case 'dictation':
      return 'listening';
    default:
      return 'counter';
  }
}

export interface Question {
  id: string;
  mode: QuizMode;
  itemType: ItemType;
  itemId: string;
  promptLabel: string;
  promptText: string;
  /** 中→日的同義詞提示（詞性＋讀音第一個假名）。 */
  promptHint: string | null;
  /** 需要朗讀的假名；null 表示不朗讀。 */
  speakText: string | null;
  options: string[] | null;
  answerIndex: number | null;
  /** 其他也算對的選項索引（同 synonymGroup）。 */
  acceptedIndexes: number[];
  /** 輸入題可接受答案（已正規化）。 */
  inputAnswers: string[] | null;
  answer: string;
  answerReading: string | null;
  example: string;
  exampleZh: string;
  note: string | null;
  errorType: ErrorType;
}

export interface Dataset {
  words: readonly Word[];
  counters: readonly CounterItem[];
}

export interface QuizScope {
  lessons: [number, number] | null;
  wordIds: string[] | null;
  counterCats: string[] | null;
  /** 只抽指定 id 的量詞（複習卡單題用）；null 表示不限制。 */
  counterIds?: string[] | null;
}

export interface QuizRequest {
  mode: QuizMode;
  /** 題數；Infinity 表示無限（抽完為止）。 */
  count: number;
  scope: QuizScope;
  seed: string | number;
  stats: Map<string, AttemptStat>;
}

export function counterLabel(item: CounterItem): string {
  return `${item.num}${item.counter}`;
}

function counterDisplayForm(item: CounterItem): string {
  const label = counterLabel(item);
  return label.trim() === '' ? item.num : label;
}

function hintFor(word: Word): string {
  const first = [...word.reading][0] ?? '';
  return `${word.pos[0] ?? ''}・${first}`;
}

export function generateQuiz(dataset: Dataset, request: QuizRequest): Question[] {
  const rng = createRng(request.seed);
  const mode = request.mode;
  const def = QUIZ_MODES.find((entry) => entry.mode === mode)!;

  if (def.itemType === 'counter') return generateCounterQuiz(dataset, request, rng);

  const maxLesson = request.scope.lessons ? request.scope.lessons[1] : 18;
  const candidates = filterWords(dataset.words, request.scope, mode);
  if (candidates.length === 0) return [];
  const counts = mode === 'dictation' ? candidates.length : Math.min(request.count, candidates.length);
  const sampled = sampleWords(candidates, counts, request.stats, rng);
  const ctx = { words: dataset.words, maxLesson, rng };
  const synonymById = buildSynonymIndex(dataset.words);

  return sampled.map((word, index) => {
    const id = `q-${mode}-${word.id}-${index}`;
    const base = {
      id,
      mode,
      itemType: 'word' as const,
      itemId: word.id,
      answer: word.jp,
      answerReading: word.reading,
      example: word.example,
      exampleZh: word.exampleZh,
      errorType: modeErrorType(mode),
      note: null,
      acceptedIndexes: [] as number[],
    };

    if (mode === 'jp2zh') {
      const distractors = pickZhDistractors(word, ctx, 3);
      const { options, answerIndex } = buildChoice([word.zh], distractors, rng);
      return {
        ...base,
        promptLabel: '看日文，選出正確的中文意思',
        promptText: word.jp,
        promptHint: null,
        speakText: word.reading,
        options,
        answerIndex,
        inputAnswers: null,
        answer: word.zh,
        note: null,
      };
    }

    if (mode === 'zh2jp') {
      const distractors = pickJpDistractors(word, ctx, 3);
      const hints = word.synonymGroup ? (synonymById.get(word.synonymGroup) ?? []) : [];
      const allowedJp = new Set([word.jp, ...hints.map((item) => item.jp)]);
      const texts = shuffleWithAnswer(word.jp, distractors.map((item) => item.jp), rng);
      const acceptedIndexes = texts.options
        .map((text, i) => (i !== texts.answerIndex && allowedJp.has(text) ? i : -1))
        .filter((i) => i >= 0);
      const other = hints.find((item) => item.jp !== word.jp);
      return {
        ...base,
        promptLabel: '看中文，選出正確的日文',
        promptText: word.zh,
        promptHint: word.synonymGroup ? hintFor(word) : null,
        speakText: null,
        options: texts.options,
        answerIndex: texts.answerIndex,
        acceptedIndexes,
        inputAnswers: null,
        note: other ? `另一個也是「${word.zh}」：${other.jp}` : null,
      };
    }

    if (mode === 'reading') {
      const distractors = pickReadingDistractors(word, ctx, 3);
      const { options, answerIndex } = buildChoice([word.reading], distractors, rng);
      return {
        ...base,
        promptLabel: '選出正確的讀音',
        promptText: word.jp,
        promptHint: null,
        speakText: null,
        options,
        answerIndex,
        inputAnswers: null,
        answer: word.reading,
        note: null,
      };
    }

    if (mode === 'listen') {
      const distractors = pickListenFormDistractors(word, ctx, 3);
      const { options, answerIndex } = buildChoice([word.jp], distractors.map((item) => item.jp), rng);
      return {
        ...base,
        promptLabel: '聽發音，選出正確的日文',
        promptText: '🔊 聽發音',
        promptHint: null,
        speakText: word.reading,
        options,
        answerIndex,
        inputAnswers: null,
        note: null,
      };
    }

    // dictation
    return {
      ...base,
      promptLabel: '聽發音，輸入假名',
      promptText: '🔊 聽發音，輸入假名',
      promptHint: null,
      speakText: word.reading,
      options: null,
      answerIndex: null,
      inputAnswers: acceptedForms(word.reading),
      answer: word.reading,
      note: null,
    };
  });
}

function generateCounterQuiz(dataset: Dataset, request: QuizRequest, rng: Rng): Question[] {
  const mode = request.mode;
  const all = dataset.counters;
  const scoped = request.scope.counterCats
    ? all.filter((item) => request.scope.counterCats!.includes(item.cat))
    : all;
  const eligible = scoped
    .filter((item) => item.reading.trim() !== '')
    .filter((item) => !request.scope.counterIds || request.scope.counterIds.includes(item.id));
  if (eligible.length === 0) return [];
  const counts = Math.min(request.count, eligible.length);
  const sampled = sampleCounters(eligible, counts, request.stats, rng);

  return sampled.map((item, index) => {
    const pool = scoped.filter((entry) => entry.cat === item.cat);
    const form = counterDisplayForm(item);
    const base = {
      id: `q-${mode}-${item.id}-${index}`,
      mode,
      itemType: 'counter' as const,
      itemId: item.id,
      answer: item.reading,
      answerReading: item.reading,
      example: '',
      exampleZh: '',
      errorType: 'counter' as const,
      note: `正解：${form} → ${item.reading}`,
      acceptedIndexes: [] as number[],
    };

    if (mode === 'counter-read') {
      const distractors = pickCounterDistractors(item, pool, all, 3, rng);
      const { options, answerIndex } = buildChoice([item.reading], distractors, rng);
      return {
        ...base,
        promptLabel: '看寫法，選出正確的讀音',
        promptText: form,
        promptHint: null,
        speakText: null,
        options,
        answerIndex,
        inputAnswers: null,
        answer: item.reading,
      };
    }

    if (mode === 'counter-listen-num') {
      const forms = pickCounterFormDistractors(item, pool, all, 3, rng);
      const { options, answerIndex } = buildChoice([form], forms, rng);
      return {
        ...base,
        promptLabel: '聽讀音，選出正確的寫法',
        promptText: '🔊 聽讀音',
        promptHint: null,
        speakText: item.reading,
        options,
        answerIndex,
        inputAnswers: null,
        answer: form,
      };
    }

    // counter-form：看讀音選寫法
    const forms = pickCounterFormDistractors(item, pool, all, 3, rng);
    const { options, answerIndex } = buildChoice([form], forms, rng);
    return {
      ...base,
      promptLabel: '看讀音，選出正確的寫法',
      promptText: item.reading,
      promptHint: item.cat,
      speakText: null,
      options,
      answerIndex,
      inputAnswers: null,
      answer: form,
    };
  });
}

function pickCounterFormDistractors(
  answer: CounterItem,
  pool: readonly CounterItem[],
  all: readonly CounterItem[],
  need: number,
  rng: Rng,
): string[] {
  const out: string[] = [];
  const used = new Set([counterDisplayForm(answer)]);
  const fill = (source: readonly CounterItem[]) => {
    const candidates = source
      .filter((item) => item.id !== answer.id)
      .map((item) => counterDisplayForm(item))
      .filter((form) => form.trim() !== '' && !used.has(form));
    for (const form of rng.shuffle([...new Set(candidates)])) {
      if (out.length >= need) return;
      used.add(form);
      out.push(form);
    }
  };
  fill(pool);
  if (out.length < need) fill(all);
  return out.slice(0, need);
}

const KANA_ONLY_RE = /^[ぁ-ゖァ-ヺー]+$/;
const KANJI_RE = /[\u3400-\u9fff々]/;

export function isKanaReading(reading: string): boolean {
  return KANA_ONLY_RE.test(reading);
}

/** 詞形是否含漢字；讀音題只考「漢字 → 讀音」。 */
export function hasKanji(jp: string): boolean {
  return KANJI_RE.test(jp);
}

function filterWords(words: readonly Word[], scope: QuizScope, mode: QuizMode): Word[] {
  let pool = [...words];
  if (scope.wordIds) {
    const ids = new Set(scope.wordIds);
    pool = pool.filter((word) => ids.has(word.id));
  } else if (scope.lessons) {
    const [min, max] = scope.lessons;
    pool = pool.filter((word) => word.lesson >= min && word.lesson <= max);
  }
  if (mode === 'reading') {
    // 規格：kanaOnly 與無漢字者不出讀音題
    pool = pool.filter(
      (word) =>
        !word.kanaOnly &&
        word.jp !== word.reading &&
        !word.boundForm &&
        hasKanji(word.jp) &&
        isKanaReading(word.reading),
    );
  }
  if (mode === 'listen' || mode === 'dictation') pool = pool.filter((word) => !word.boundForm);
  return pool;
}

function sampleWords(
  words: readonly Word[],
  count: number,
  stats: Map<string, AttemptStat>,
  rng: Rng,
): Word[] {
  const weights = weightsFor(
    words.map((word) => ({ itemType: 'word' as const, itemId: word.id })),
    stats,
  );
  return rng.weightedSample(words, weights, count);
}

function sampleCounters(
  counters: readonly CounterItem[],
  count: number,
  stats: Map<string, AttemptStat>,
  rng: Rng,
): CounterItem[] {
  const weights = weightsFor(
    counters.map((counter) => ({ itemType: 'counter' as const, itemId: counter.id })),
    stats,
  );
  return rng.weightedSample(counters, weights, count);
}

export function buildSynonymIndex(words: readonly Word[]): Map<string, Word[]> {
  const map = new Map<string, Word[]>();
  for (const word of words) {
    if (!word.synonymGroup) continue;
    const list = map.get(word.synonymGroup) ?? [];
    list.push(word);
    map.set(word.synonymGroup, list);
  }
  return map;
}

function buildChoice(
  answers: string[],
  distractors: string[],
  rng: Rng,
): { options: string[]; answerIndex: number } {
  return shuffleWithAnswer(answers[0]!, distractors, rng);
}

function shuffleWithAnswer(
  answer: string,
  distractors: string[],
  rng: Rng,
): { options: string[]; answerIndex: number } {
  const options = rng.shuffle([answer, ...distractors]);
  return { options, answerIndex: options.indexOf(answer) };
}

/** 判斷選擇題作答是否正確。 */
export function gradeChoice(question: Question, selectedIndex: number): boolean {
  return selectedIndex === question.answerIndex || question.acceptedIndexes.includes(selectedIndex);
}

export function statKey(question: Question): string {
  return itemKey(question.itemType, question.itemId);
}

export function normalizeForCompare(text: string): string {
  return normalizeAnswer(text);
}
