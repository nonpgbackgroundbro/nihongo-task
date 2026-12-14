import {
  DefaultScheduler,
  Rating,
  State,
  type DefaultSchedulerCard,
  type DefaultSchedulerRevlog,
  type Grade,
} from 'ts-fsrs';
import { cardKey, type CardState, type CardStateName } from './card';
import type { Direction, GradeValue, ItemType } from './types';
import { createRng, type Rng } from './random';
import { getStudyDay } from './studyDay';

/**
 * 明確指定 FSRS-6：FSRS-7 為 ts-fsrs 最新預設，但卡片多了 stabilityFast 欄位、
 * 且學習步驟行為不同；本 App 需要穩定的使用者資料結構與可預期的學習步驟，
 * 因此固定 FSRS-6（仍為官方支援的模型，目標記憶率預設 0.9）。詳見 DECISIONS。
 */
export type Scheduler = DefaultScheduler<'FSRS-6'>;
export type FsrsCard = DefaultSchedulerCard<'FSRS-6'>;
export type FsrsRevlog = DefaultSchedulerRevlog<'FSRS-6'>;
export interface FsrsPreviewItem {
  card: FsrsCard;
  revlog: FsrsRevlog;
}

export interface FsrsSettings {
  desiredRetention: number;
  enableShortTerm: boolean;
  enableFuzz: boolean;
  maximumInterval: number;
}

export const DEFAULT_FSRS_SETTINGS: FsrsSettings = {
  desiredRetention: 0.9,
  enableShortTerm: true,
  enableFuzz: false,
  maximumInterval: 36500,
};

export async function createScheduler(settings: Partial<FsrsSettings> = {}): Promise<Scheduler> {
  const merged = { ...DEFAULT_FSRS_SETTINGS, ...settings };
  return DefaultScheduler<'FSRS-6'>({
    version: 'FSRS-6',
    desiredRetention: merged.desiredRetention,
    enableShortTerm: merged.enableShortTerm,
    enableFuzz: merged.enableFuzz,
    maximumInterval: merged.maximumInterval,
  });
}

const STATE_NAME: Record<number, CardStateName> = {
  [State.New]: 'new',
  [State.Learning]: 'learning',
  [State.Review]: 'review',
  [State.Relearning]: 'relearning',
};

/** ts-fsrs 的 scheduleStatus 只有 new / learning / review 三種（relearning 屬於 learning）。 */
const SCHEDULE_STATUS: Record<CardStateName, 'new' | 'learning' | 'review'> = {
  new: 'new',
  learning: 'learning',
  relearning: 'learning',
  review: 'review',
};

const STATE_VALUE: Record<CardStateName, State> = {
  new: State.New,
  learning: State.Learning,
  review: State.Review,
  relearning: State.Relearning,
};

export function newCardState(
  itemType: ItemType,
  itemId: string,
  direction: Direction,
  now: Date,
): CardState {
  return {
    key: cardKey(itemType, itemId, direction),
    itemType,
    itemId,
    direction,
    dueAt: now.getTime(),
    lastReviewAt: null,
    stability: 0,
    difficulty: 0,
    scheduledDays: 0,
    learningStep: 0,
    state: 'new',
    reps: 0,
    lapses: 0,
  };
}

export function toFsrsCard(state: CardState): FsrsCard {
  return {
    dueAt: new Date(state.dueAt),
    lastReviewAt: state.lastReviewAt === null ? null : new Date(state.lastReviewAt),
    stability: state.stability,
    difficulty: state.difficulty,
    scheduledDays: state.scheduledDays,
    learningStep: state.learningStep,
    state: STATE_VALUE[state.state],
    scheduleStatus: SCHEDULE_STATUS[state.state],
    reps: state.reps,
    lapses: state.lapses,
    cardId: state.key,
  } as unknown as FsrsCard;
}

export function fromFsrsCard(base: CardState, card: FsrsCard): CardState {
  return {
    ...base,
    dueAt: new Date(card.dueAt).getTime(),
    lastReviewAt: card.lastReviewAt === null ? null : new Date(card.lastReviewAt).getTime(),
    stability: card.stability,
    difficulty: card.difficulty,
    scheduledDays: card.scheduledDays,
    learningStep: card.learningStep ?? 0,
    state: STATE_NAME[card.state] ?? 'new',
    reps: card.reps,
    lapses: card.lapses,
  };
}

export const GRADES: GradeValue[] = [1, 2, 3, 4];

export const GRADE_LABEL: Record<GradeValue, string> = {
  1: '忘了',
  2: '困難',
  3: '記得',
  4: '簡單',
};

const RATING: Record<GradeValue, Grade> = {
  1: Rating.Again,
  2: Rating.Hard,
  3: Rating.Good,
  4: Rating.Easy,
};

export interface GradePreview {
  grade: GradeValue;
  dueAt: number;
  label: string;
}

/** 預覽四種評分對應的下次出現時間。 */
export function previewGrades(scheduler: Scheduler, card: CardState, now: Date): GradePreview[] {
  const fsrsCard = toFsrsCard(card);
  const preview = scheduler.preview({ card: fsrsCard, now });
  const items = Array.from(preview) as unknown as FsrsPreviewItem[];
  return GRADES.map((grade) => {
    const item = items.find((entry) => entry.revlog.rating === RATING[grade]);
    const dueAt = item ? new Date(item.card.dueAt).getTime() : now.getTime();
    return { grade, dueAt, label: formatDueLabel(dueAt, now) };
  });
}

export interface GradedCard {
  card: CardState;
  revlog: FsrsRevlog;
}

export function applyGrade(scheduler: Scheduler, card: CardState, now: Date, grade: GradeValue): GradedCard {
  const result = scheduler.review({ card: toFsrsCard(card), now, grade: RATING[grade] });
  return { card: fromFsrsCard(card, result.card), revlog: result.revlog };
}

export function rollbackGrade(scheduler: Scheduler, card: CardState, revlog: FsrsRevlog): CardState {
  const restored = scheduler.rollback({ card: toFsrsCard(card), revlog });
  return fromFsrsCard(card, restored);
}

/** 下次出現時間的繁體中文說明。 */
export function formatDueLabel(dueAt: number, now: Date): string {
  const diff = dueAt - now.getTime();
  if (diff <= 0) return '現在';
  const minutes = diff / 60000;
  if (minutes < 1) return '不到 1 分鐘後';
  if (minutes < 60) return `${Math.round(minutes)} 分鐘後`;
  const hours = minutes / 60;
  if (hours < 24) return `${Math.round(hours)} 小時後`;
  const days = hours / 24;
  if (days < 30) return `${Math.round(days)} 天後`;
  if (days < 365) return `${Math.round(days / 30)} 個月後`;
  return `${(days / 365).toFixed(1)} 年後`;
}

export const REQUEUE_WITHIN_MS = 20 * 60 * 1000;

export interface QueueSettings {
  newPerDay: number;
  reviewPerDay: number;
  enabledDirections: Direction[];
  lessonMin: number;
  lessonMax: number;
  countersEnabled: boolean;
  counterNewPerDay: number;
}

export interface NewQueueItem {
  itemType: ItemType;
  itemId: string;
  direction: Direction;
}

export interface QueueResult {
  /** 到期複習（越過期越先）。 */
  due: CardState[];
  /** 新卡：已存在的 new 卡與尚未建立卡片的候選。 */
  new: NewQueueItem[];
  /** 今日剩餘複習額度。 */
  reviewRemaining: number;
  /** 今日剩餘新卡額度（單字）。 */
  newRemaining: number;
  /** 今日剩餘新卡額度（量詞）。 */
  counterNewRemaining: number;
  /** 今日已用額度。 */
  used: { review: number; newWords: number; newCounters: number };
}

export interface LogLike {
  studyDay: string;
  cardKey: string;
  wasNew: boolean;
  itemType: ItemType;
}

export interface QueueInput {
  cards: CardState[];
  logs: LogLike[];
  settings: QueueSettings;
  words: { id: string; lesson: number }[];
  counters: { id: string }[];
  now: Date;
  seed?: string | number;
}

export function buildQueue(input: QueueInput): QueueResult {
  const { cards, logs, settings, words, counters, now } = input;
  const today = getStudyDay(now);
  const rng: Rng = createRng(input.seed ?? today);
  const nowMs = now.getTime();

  const todaysLogs = logs.filter((log) => log.studyDay === today);
  const usedReview = todaysLogs.filter((log) => !log.wasNew).length;
  const usedNewWords = todaysLogs.filter((log) => log.wasNew && log.itemType === 'word').length;
  const usedNewCounters = todaysLogs.filter((log) => log.wasNew && log.itemType === 'counter').length;

  const reviewRemaining = Math.max(0, settings.reviewPerDay - usedReview);
  const newRemaining = Math.max(0, settings.newPerDay - usedNewWords);
  const counterNewRemaining = settings.countersEnabled
    ? Math.max(0, settings.counterNewPerDay - usedNewCounters)
    : 0;

  const due = cards
    .filter((card) => card.state !== 'new' && card.dueAt <= nowMs)
    .sort((a, b) => a.dueAt - b.dueAt)
    .slice(0, reviewRemaining);

  const cardKeys = new Set(cards.map((card) => card.key));
  const existingNew = cards.filter((card) => card.state === 'new');

  const newWordCandidates: NewQueueItem[] = [];
  const sortedWords = [...words].sort((a, b) => (a.lesson - b.lesson) || a.id.localeCompare(b.id));
  for (const word of sortedWords) {
    if (word.lesson < settings.lessonMin || word.lesson > settings.lessonMax) continue;
    for (const direction of settings.enabledDirections) {
      const key = cardKey('word', word.id, direction);
      if (cardKeys.has(key)) continue;
      newWordCandidates.push({ itemType: 'word', itemId: word.id, direction });
    }
  }

  const newCounterCandidates: NewQueueItem[] = [];
  if (settings.countersEnabled) {
    for (const counter of counters) {
      const key = cardKey('counter', counter.id, 'read');
      if (cardKeys.has(key)) continue;
      newCounterCandidates.push({ itemType: 'counter', itemId: counter.id, direction: 'read' });
    }
  }

  const existingNewWords = existingNew.filter((card) => card.itemType === 'word');
  const existingNewCounters = existingNew.filter((card) => card.itemType === 'counter');

  const wordSlots = Math.max(0, newRemaining - existingNewWords.length);
  const counterSlots = Math.max(0, counterNewRemaining - existingNewCounters.length);

  // 引入順序：依課數升冪、課內依 id（決定性）；同優先度內洗牌只影響呈現順序。
  const selectedWords = newWordCandidates.slice(0, wordSlots);
  const selectedCounters = newCounterCandidates.slice(0, counterSlots);

  const newQueue: NewQueueItem[] = rng.shuffle([
    ...existingNewWords.map(toNewItem),
    ...selectedWords,
    ...existingNewCounters.map(toNewItem),
    ...selectedCounters,
  ]);

  return {
    due,
    new: newQueue,
    reviewRemaining,
    newRemaining,
    counterNewRemaining,
    used: { review: usedReview, newWords: usedNewWords, newCounters: usedNewCounters },
  };
}

function toNewItem(card: CardState): NewQueueItem {
  return { itemType: card.itemType, itemId: card.itemId, direction: card.direction };
}

