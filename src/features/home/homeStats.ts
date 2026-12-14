import type { CardState } from '../../domain/card';
import { LEECH_LAPSES } from '../../domain/constants';
import type { ErrorType } from '../../domain/types';

export { activeDays, dailyActivity } from '../../domain/stats';
export type { AttemptLike, LogLike, DayActivity } from '../../domain/stats';

export function highestLeechCount(cards: CardState[]): number {
  const byItem = new Map<string, number>();
  for (const card of cards) {
    byItem.set(card.itemId, Math.max(byItem.get(card.itemId) ?? 0, card.lapses));
  }
  let count = 0;
  for (const lapses of byItem.values()) if (lapses >= LEECH_LAPSES) count += 1;
  return count;
}

export const ERROR_TYPE_LABEL: Record<ErrorType, string> = {
  meaning: '字義',
  reading: '讀音',
  listening: '聽力',
  counter: '量詞',
};
