import { describe, expect, it } from 'vitest';
import { counters, words } from './helpers';
import { createRng } from '../src/domain/random';
import {
  counterDistractors,
  editDistance,
  isValidKanaSequence,
  moraCountOf,
  mutateReading,
  pickCounterDistractors,
  pickJpDistractors,
  pickListenFormDistractors,
  pickReadingDistractors,
  pickZhDistractors,
} from '../src/domain/distractors';
import { generateQuiz, hasKanji, isKanaReading, QUIZ_MODES, type QuizMode } from '../src/domain/quiz';
import type { Word } from '../src/domain/types';
import { buildAttemptStats, computeWeight } from '../src/domain/weights';

const CHOICE_MODES: QuizMode[] = ['jp2zh', 'zh2jp', 'reading', 'listen'];
const COUNTER_MODES: QuizMode[] = ['counter-read', 'counter-listen-num', 'counter-form'];

const emptyStats = buildAttemptStats([]);

describe('屬性測試：所有 1119 字 × 每種選擇題型', () => {
  for (const mode of CHOICE_MODES) {
    it(`${mode}：恰好 4 個互不重複選項、正解恰出現一次`, () => {
      const failures: string[] = [];
      for (const word of words) {
        if (mode === 'reading' && (word.kanaOnly || word.boundForm || !hasKanji(word.jp) || !isKanaReading(word.reading))) continue;
        if ((mode === 'listen' || mode === 'dictation') && word.boundForm) continue;
        for (let round = 0; round < 2; round += 1) {
          const [question] = generateQuiz(
            { words, counters },
            {
              mode,
              count: 1,
              scope: { lessons: null, wordIds: [word.id], counterCats: null },
              seed: `${mode}-${word.id}-${round}`,
              stats: emptyStats,
            },
          );
          if (!question) {
            failures.push(`${word.id}: 沒有產生題目`);
            continue;
          }
          const options = question.options!;
          if (options.length !== 4) failures.push(`${word.id}: 選項數 ${options.length}`);
          if (new Set(options).size !== 4) failures.push(`${word.id}: 選項重複 ${options.join('｜')}`);
          if (options.filter((text) => text === question.answer).length !== 1) {
            failures.push(`${word.id}: 正解不是恰好一次`);
          }
          if (question.answerIndex === null || options[question.answerIndex] !== question.answer) {
            failures.push(`${word.id}: answerIndex 錯誤`);
          }
          for (const index of question.acceptedIndexes) {
            if (index === question.answerIndex) failures.push(`${word.id}: acceptedIndexes 含正解`);
          }
          if (failures.length > 20) break;
        }
        if (failures.length > 20) break;
      }
      expect(failures.slice(0, 20)).toEqual([]);
    });
  }

  it('所有選擇題型：不得與正解同 homographGroup／synonymGroup', () => {
    const failures: string[] = [];
    const byZh = new Map<string, string[]>();
    for (const word of words) {
      const list = byZh.get(word.zh) ?? [];
      list.push(word.id);
      byZh.set(word.zh, list);
    }
    const rng = createRng('group-check');
    for (const word of words) {
      const ctx = { words, maxLesson: 18, rng };
      const zhOptions = pickZhDistractors(word, ctx, 3);
      for (const option of zhOptions) {
        for (const id of byZh.get(option) ?? []) {
          const other = words.find((entry) => entry.id === id)!;
          if (other.homographGroup && other.homographGroup === word.homographGroup) {
            failures.push(`${word.id} zh 干擾項命中同形群組：${option}`);
          }
          if (other.synonymGroup && other.synonymGroup === word.synonymGroup) {
            failures.push(`${word.id} zh 干擾項命中同義群組：${option}`);
          }
        }
      }
      const jpWords = pickJpDistractors(word, ctx, 3);
      for (const other of jpWords) {
        if (other.homographGroup && other.homographGroup === word.homographGroup) {
          failures.push(`${word.id} jp 干擾項命中同形群組：${other.id}`);
        }
        if (other.synonymGroup && other.synonymGroup === word.synonymGroup) {
          failures.push(`${word.id} jp 干擾項命中同義群組：${other.id}`);
        }
        if (other.jp === word.jp || other.reading === word.reading) {
          failures.push(`${word.id} jp 干擾項與正解同形：${other.id}`);
        }
      }
      const listenWords = pickListenFormDistractors(word, ctx, 3);
      for (const other of listenWords) {
        if (other.jp === word.jp) failures.push(`${word.id} 聽音干擾項同詞形：${other.id}`);
        if (other.homographGroup && other.homographGroup === word.homographGroup) {
          failures.push(`${word.id} 聽音干擾項命中同形群組：${other.id}`);
        }
      }
      if (failures.length > 20) break;
    }
    expect(failures.slice(0, 20)).toEqual([]);
  });

  it('讀音題干擾項全都合法且 ≠ 正解，且至少 2 個來自變形（可行時）', () => {
    const failures: string[] = [];
    const rng = createRng('reading-check');
    let mutationShortfalls = 0;
    for (const word of words) {
      if (word.kanaOnly || word.boundForm || !hasKanji(word.jp) || !isKanaReading(word.reading)) continue;
      const options = pickReadingDistractors(word, { words, maxLesson: 18, rng }, 3);
      if (options.length !== 3) failures.push(`${word.id}: 干擾項數 ${options.length}`);
      if (new Set(options).size !== options.length) failures.push(`${word.id}: 干擾項重複`);
      const otherReadings = new Set(
        words.filter((entry) => entry.jp === word.jp).map((entry) => entry.reading),
      );
      for (const option of options) {
        if (option === word.reading) failures.push(`${word.id}: 干擾項等於正解`);
        if (otherReadings.has(option)) failures.push(`${word.id}: 干擾項是同漢字其他讀音 ${option}`);
        if (!isValidKanaSequence(option)) failures.push(`${word.id}: 不合法假名序列 ${option}`);
      }
      const mutations = mutateReading(word.reading).filter(isValidKanaSequence).filter((value) => value !== word.reading);
      const fromMutation = options.filter((option) => mutations.includes(option));
      if (mutations.length >= 2 && fromMutation.length < 2) mutationShortfalls += 1;
      if (failures.length > 20) break;
    }
    expect(failures.slice(0, 20)).toEqual([]);
    // 變形不足的情況必須極少（僅單一假名且無清濁對應者），列入回報
    expect(mutationShortfalls).toBeLessThan(60);
  });

  it('讀音題只出有漢字且非 kanaOnly 的單字', () => {
    const eligible = words.filter(
      (word) => !word.kanaOnly && hasKanji(word.jp) && !word.boundForm && isKanaReading(word.reading),
    );
    expect(eligible.length).toBeGreaterThan(600);
    // 不含漢字的詞形（例：CD、ATM、たばこ）一律不出讀音題
    for (const id of ['L01-0084', 'L02-0041', 'L09-0032', 'L12-0017']) {
      const word = words.find((entry) => entry.id === id)!;
      expect(hasKanji(word.jp)).toBe(false);
      const questions = generateQuiz(
        { words, counters },
        {
          mode: 'reading',
          count: 5,
          scope: { lessons: null, wordIds: [word.id], counterCats: null },
          seed: `excl-${id}`,
          stats: emptyStats,
        },
      );
      expect(questions).toHaveLength(0);
    }
    const questions = generateQuiz(
      { words, counters },
      {
        mode: 'reading',
        count: 50,
        scope: { lessons: null, wordIds: null, counterCats: null },
        seed: 'reading-scope',
        stats: emptyStats,
      },
    );
    expect(questions).toHaveLength(50);
    for (const question of questions) {
      const word = words.find((entry) => entry.id === question.itemId)!;
      expect(word.kanaOnly).toBe(false);
      expect(hasKanji(word.jp)).toBe(true);
    }
  });

  it('聽音與聽寫不出 boundForm', () => {
    for (const mode of ['listen', 'dictation'] as QuizMode[]) {
      const questions = generateQuiz(
        { words, counters },
        {
          mode,
          count: 60,
          scope: { lessons: null, wordIds: null, counterCats: null },
          seed: `bound-${mode}`,
          stats: emptyStats,
        },
      );
      for (const question of questions) {
        const word = words.find((entry) => entry.id === question.itemId)!;
        expect(word.boundForm).toBe(false);
      }
    }
  });

  it('候選足夠時優先同詞性', () => {
    const rng = createRng('pos-check');
    let checked = 0;
    for (const word of words) {
      if (word.pos[0] !== '名詞') continue;
      const samePos = words.filter((entry) => entry.id !== word.id && entry.pos[0] === '名詞');
      if (samePos.length < 12) continue;
      const samePosZh = new Set(samePos.map((entry) => entry.zh));
      const picked = pickZhDistractors(word, { words, maxLesson: 18, rng }, 3);
      for (const zh of picked) {
        expect(samePosZh.has(zh)).toBe(true);
      }
      checked += 1;
      if (checked > 200) break;
    }
    expect(checked).toBeGreaterThan(50);
  });

  it('同詞性優先：人工資料集', () => {
    const rng = createRng('synthetic');
    const synthetic: Word[] = [
      ...Array.from({ length: 20 }, (_, i) => ({
        id: `L01-0${100 + i}`, lesson: 1, jp: `名詞${i}`, reading: `めいし${i}`,
        zh: `意思${i}`, pos: ['名詞'] as const as unknown as Word['pos'], example: '', exampleZh: '', hasExample: false,
        kanaOnly: false, boundForm: false, verbGroup: null, verbType: null,
        verbGroupSource: null, homographGroup: null, synonymGroup: null,
      })),
      ...Array.from({ length: 8 }, (_, i) => ({
        id: `L01-0${200 + i}`, lesson: 1, jp: `動詞${i}`, reading: `どうし${i}`,
        zh: `動作意思${i}`, pos: ['動詞'] as const as unknown as Word['pos'], example: '', exampleZh: '', hasExample: false,
        kanaOnly: false, boundForm: false, verbGroup: 1 as const, verbType: 'godan' as const,
        verbGroupSource: 'auto' as const, homographGroup: null, synonymGroup: null,
      })),
    ];
    const answer = synthetic[0]!;
    const nounZh = new Set(synthetic.filter((entry) => entry.pos[0] === '名詞').map((entry) => entry.zh));
    for (let round = 0; round < 20; round += 1) {
      const picked = pickZhDistractors(answer, { words: synthetic, maxLesson: 1, rng }, 3);
      expect(picked).toHaveLength(3);
      for (const zh of picked) expect(nounZh.has(zh)).toBe(true);
    }
  });
});

describe('量詞干擾項', () => {
  it('移植規則：促音與清濁半濁', () => {
    expect(counterDistractors('いっぽん')).toContain('いぽん');
    expect(counterDistractors('はちじ')).toContain('ばちじ');
    expect(counterDistractors('はっぷん')).toContain('はぷん');
    expect(counterDistractors('いちじ')).toHaveLength(3);
    for (const value of counterDistractors('いちじ')) {
      expect(value).not.toBe('いちじ');
    }
  });

  it('所有量詞 × 三種量詞題型：4 個互不重複選項、正解恰一次', () => {
    for (const mode of COUNTER_MODES) {
      const failures: string[] = [];
      for (const item of counters) {
        const questions = generateQuiz(
          { words, counters },
          {
            mode,
            count: 1,
            scope: { lessons: null, wordIds: null, counterCats: [item.cat] },
            seed: `${mode}-${item.id}`,
            stats: emptyStats,
          },
        );
        const question = questions.find((entry) => entry.itemId === item.id);
        if (!question) continue;
        const options = question.options!;
        if (options.length !== 4) failures.push(`${item.id}: 選項數 ${options.length}`);
        if (new Set(options).size !== 4) failures.push(`${item.id}: 選項重複`);
        if (options.filter((text) => text === question.answer).length !== 1) {
          failures.push(`${item.id}: 正解次數異常`);
        }
      }
      expect(failures.slice(0, 10)).toEqual([]);
    }
  });

  it('讀音題干擾項不與類別內其他讀音衝突', () => {
    const rng = createRng('counter-dup');
    for (const cat of [...new Set(counters.map((item) => item.cat))]) {
      const pool = counters.filter((item) => item.cat === cat);
      for (const item of pool) {
        const picked = pickCounterDistractors(item, pool, counters, 3, rng);
        expect(picked).toHaveLength(3);
        expect(new Set(picked).size).toBe(3);
        expect(picked).not.toContain(item.reading);
      }
    }
  });
});

describe('聽音選字相近度', () => {
  it('拍數與編輯距離計算', () => {
    expect(moraCountOf('きょう')).toBe(2);
    expect(moraCountOf('いっぱい')).toBe(4);
    expect(editDistance('たべる', 'たべる')).toBe(0);
    expect(editDistance('たべる', 'のべる')).toBe(1);
    expect(editDistance('たべる', 'のむ')).toBe(3);
  });
});

describe('抽題權重', () => {
  it('w = 1 + 3 × errRate + (未作答 0.5)', async () => {
    const stats = buildAttemptStats([
      { itemType: 'word', itemId: 'A', correct: false },
      { itemType: 'word', itemId: 'A', correct: true },
      { itemType: 'word', itemId: 'B', correct: false },
      { itemType: 'word', itemId: 'B', correct: false },
    ]);
    expect(computeWeight(stats.get('word:A'))).toBeCloseTo(1 + 3 * 0.5);
    expect(computeWeight(stats.get('word:B'))).toBeCloseTo(1 + 3 * 1);
    expect(computeWeight(undefined)).toBeCloseTo(1.5);
  });

  it('同種子結果可重現，不同種子不同', () => {
    const request = {
      mode: 'jp2zh' as QuizMode,
      count: 20,
      scope: { lessons: [1, 18] as [number, number], wordIds: null, counterCats: null },
      stats: emptyStats,
    };
    const a = generateQuiz({ words, counters }, { ...request, seed: 'seed-1' }).map((q) => q.itemId);
    const b = generateQuiz({ words, counters }, { ...request, seed: 'seed-1' }).map((q) => q.itemId);
    const c = generateQuiz({ words, counters }, { ...request, seed: 'seed-2' }).map((q) => q.itemId);
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
    expect(new Set(a).size).toBe(20);
  });

  it('錯越多的字越容易被抽到', () => {
    const attempts = [
      ...Array.from({ length: 30 }, () => ({ itemType: 'word' as const, itemId: 'L01-0001', correct: false })),
      ...Array.from({ length: 30 }, () => ({ itemType: 'word' as const, itemId: 'L01-0002', correct: true })),
    ];
    const stats = buildAttemptStats(attempts);
    let badCount = 0;
    let goodCount = 0;
    for (let round = 0; round < 200; round += 1) {
      const questions = generateQuiz(
        { words: words.filter((w) => w.id === 'L01-0001' || w.id === 'L01-0002'), counters },
        {
          mode: 'jp2zh',
          count: 1,
          scope: { lessons: null, wordIds: ['L01-0001', 'L01-0002'], counterCats: null },
          seed: `bias-${round}`,
          stats,
        },
      );
      if (questions[0]!.itemId === 'L01-0001') badCount += 1;
      else goodCount += 1;
    }
    expect(badCount).toBeGreaterThan(goodCount);
  });
});

describe('題型清單', () => {
  it('八種題型都有定義', () => {
    expect(QUIZ_MODES.map((entry) => entry.mode)).toEqual([
      'jp2zh', 'zh2jp', 'reading', 'listen', 'dictation',
      'counter-read', 'counter-listen-num', 'counter-form',
    ]);
  });

  it('無限題數會抽完為止', () => {
    const scope = { lessons: [1, 1] as [number, number], wordIds: null, counterCats: null };
    const all = generateQuiz(
      { words, counters },
      { mode: 'jp2zh', count: Number.POSITIVE_INFINITY, scope, seed: 'all', stats: emptyStats },
    );
    expect(all.length).toBe(words.filter((word) => word.lesson === 1).length);
    expect(new Set(all.map((question) => question.itemId)).size).toBe(all.length);
  });
});
