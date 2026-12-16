import type { CardState } from './card';
import { generateQuiz, type Dataset, type Question, type QuizMode } from './quiz';

/**
 * 複習卡要先作答的情況：第一次學的新卡，以及曾經忘記過的卡。
 * 熟卡維持「翻面 → 自評」的快速流程，避免每張卡都變慢。
 */
export function needsQuiz(card: CardState): boolean {
  return card.state === 'new' || card.lapses > 0;
}

/** 依卡片方向決定複習時要考的題型。 */
export function studyModeFor(card: CardState): QuizMode {
  if (card.itemType === 'counter') return 'counter-read';
  if (card.direction === 'zh2jp') return 'zh2jp';
  if (card.direction === 'listen') return 'listen';
  return 'jp2zh';
}

/**
 * 為單一複習卡產生 4 選 1 題目。干擾項規則與練習題完全相同（同群組／同義詞排除）。
 * 無法出題時（例如 boundForm 的聽音卡）回傳 null，卡片就退回單純翻面。
 */
export function buildStudyQuestion(dataset: Dataset, card: CardState, seed: string): Question | null {
  const mode = studyModeFor(card);
  const [question] = generateQuiz(dataset, {
    mode,
    count: 1,
    scope: {
      lessons: null,
      wordIds: card.itemType === 'word' ? [card.itemId] : null,
      counterCats: null,
      counterIds: card.itemType === 'counter' ? [card.itemId] : null,
    },
    seed,
    stats: new Map(),
  });
  return question ?? null;
}
