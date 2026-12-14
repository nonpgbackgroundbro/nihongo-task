import type { Direction, ItemType } from './types';

export type CardStateName = 'new' | 'learning' | 'review' | 'relearning';

export interface CardState {
  /** `${itemType}:${itemId}:${direction}` */
  key: string;
  itemType: ItemType;
  itemId: string;
  direction: Direction;
  dueAt: number;
  lastReviewAt: number | null;
  stability: number;
  difficulty: number;
  scheduledDays: number;
  learningStep: number;
  state: CardStateName;
  reps: number;
  lapses: number;
}

export function cardKey(itemType: ItemType, itemId: string, direction: Direction): string {
  return `${itemType}:${itemId}:${direction}`;
}

export function parseCardKey(key: string): { itemType: ItemType; itemId: string; direction: Direction } {
  const [itemType, itemId, direction] = key.split(':');
  return {
    itemType: itemType as ItemType,
    itemId: itemId!,
    direction: direction as Direction,
  };
}

export function isReviewState(card: CardState): boolean {
  return card.state === 'review' || card.state === 'relearning';
}

export function isLearningState(card: CardState): boolean {
  return card.state === 'learning' || card.state === 'relearning';
}
