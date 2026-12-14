import type { CardState } from './card';
import type { Direction } from './types';

export const FAMILIAR_STABILITY_DAYS = 21;

export type Mastery = 'new' | 'learning' | 'familiar';

/**
 * 單字掌握度。
 * - 未學：沒有任何已評分的卡片。
 * - 學習中：已評分過，但啟用方向中最不成熟的一張 stability < 21 天，或處於學習／重學狀態，
 *           或仍有啟用方向尚未建立卡片。
 * - 熟悉：所有啟用方向的卡片 stability >= 21 天且不在學習／重學狀態。
 */
export function classifyMastery(cards: CardState[], enabledDirections: readonly Direction[]): Mastery {
  const active = cards.filter((card) => enabledDirections.includes(card.direction));
  const reviewed = active.filter((card) => card.reps > 0);
  if (reviewed.length === 0) return 'new';
  const missingDirection = enabledDirections.some(
    (direction) => !active.some((card) => card.direction === direction),
  );
  if (missingDirection) return 'learning';
  const allMature = active.every(
    (card) => card.state === 'review' && card.stability >= FAMILIAR_STABILITY_DAYS,
  );
  return allMature ? 'familiar' : 'learning';
}

export interface LessonMasteryRow {
  lesson: number;
  total: number;
  new: number;
  learning: number;
  familiar: number;
  familiarPercent: number;
}

export function lessonMastery(
  words: { id: string; lesson: number }[],
  cardsByWord: Map<string, CardState[]>,
  enabledDirections: readonly Direction[],
): LessonMasteryRow[] {
  const rows = new Map<number, LessonMasteryRow>();
  for (const word of words) {
    const row =
      rows.get(word.lesson) ??
      { lesson: word.lesson, total: 0, new: 0, learning: 0, familiar: 0, familiarPercent: 0 };
    row.total += 1;
    const mastery = classifyMastery(cardsByWord.get(word.id) ?? [], enabledDirections);
    row[mastery] += 1;
    rows.set(word.lesson, row);
  }
  const out = [...rows.values()].sort((a, b) => a.lesson - b.lesson);
  for (const row of out) {
    row.familiarPercent = row.total === 0 ? 0 : Math.round((row.familiar / row.total) * 100);
  }
  return out;
}

export const LEECH_LAPSES = 6;

export function isLeech(card: CardState): boolean {
  return card.lapses >= LEECH_LAPSES;
}
