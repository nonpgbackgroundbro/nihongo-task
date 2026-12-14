import type { CardState } from './card';
import { classifyMastery, type Mastery } from './mastery';
import { ACTIVE_DAY_MINIMUM, LEECH_LAPSES } from './constants';
import type { Direction, ErrorType } from './types';

export interface LogLike {
  itemId: string;
  itemType: 'word' | 'counter';
  studyDay: string;
  wasNew: boolean;
}

export interface AttemptLike {
  itemId: string;
  itemType: 'word' | 'counter';
  studyDay: string;
  correct: boolean;
  errorType: ErrorType | null;
}

export interface DayActivity {
  day: string;
  reviews: number;
  answers: number;
  total: number;
  correct: number;
  accuracy: number;
}

export function dailyActivity(logs: LogLike[], attempts: AttemptLike[], days: string[]): DayActivity[] {
  const map = new Map<string, DayActivity>();
  for (const day of days) map.set(day, { day, reviews: 0, answers: 0, total: 0, correct: 0, accuracy: 0 });
  for (const log of logs) {
    const row = map.get(log.studyDay);
    if (row) row.reviews += 1;
  }
  for (const attempt of attempts) {
    const row = map.get(attempt.studyDay);
    if (!row) continue;
    row.answers += 1;
    row.total += 1;
    if (attempt.correct) row.correct += 1;
  }
  return days.map((day) => {
    const row = map.get(day)!;
    row.total = row.reviews + row.answers;
    row.accuracy = row.answers === 0 ? 0 : Math.round((row.correct / row.answers) * 100);
    return row;
  });
}

export function activeDays(logs: LogLike[], attempts: AttemptLike[], minimum = ACTIVE_DAY_MINIMUM): Set<string> {
  const counts = new Map<string, number>();
  for (const log of logs) counts.set(log.studyDay, (counts.get(log.studyDay) ?? 0) + 1);
  for (const attempt of attempts) counts.set(attempt.studyDay, (counts.get(attempt.studyDay) ?? 0) + 1);
  const out = new Set<string>();
  for (const [day, count] of counts) if (count >= minimum) out.add(day);
  return out;
}

export function wordMastery(words: { id: string }[], cardsByItem: Map<string, CardState[]>, directions: Direction[]): Map<string, Mastery> {
  const out = new Map<string, Mastery>();
  for (const word of words) out.set(word.id, classifyMastery(cardsByItem.get(word.id) ?? [], directions));
  return out;
}

export function leechWords(
  words: { id: string; jp: string; zh: string; lesson: number }[],
  cardsByItem: Map<string, CardState[]>,
): { word: (typeof words)[number]; lapses: number }[] {
  const out: { word: (typeof words)[number]; lapses: number }[] = [];
  for (const word of words) {
    const cards = cardsByItem.get(word.id) ?? [];
    const lapses = cards.reduce((max, card) => Math.max(max, card.lapses), 0);
    if (lapses >= LEECH_LAPSES) out.push({ word, lapses });
  }
  return out.sort((a, b) => b.lapses - a.lapses);
}

export interface WeakWord {
  itemId: string;
  itemType: 'word' | 'counter';
  total: number;
  wrong: number;
  errRate: number;
}

export function weakestItems(attempts: AttemptLike[], limit = 20): WeakWord[] {
  const map = new Map<string, WeakWord>();
  for (const attempt of attempts) {
    const key = `${attempt.itemType}:${attempt.itemId}`;
    const row = map.get(key) ?? { itemId: attempt.itemId, itemType: attempt.itemType, total: 0, wrong: 0, errRate: 0 };
    row.total += 1;
    if (!attempt.correct) row.wrong += 1;
    map.set(key, row);
  }
  return [...map.values()]
    .map((row) => ({ ...row, errRate: row.total === 0 ? 0 : row.wrong / row.total }))
    .filter((row) => row.wrong > 0)
    .sort((a, b) => b.errRate - a.errRate || b.wrong - a.wrong || b.total - a.total)
    .slice(0, limit);
}

export interface PosAccuracy {
  pos: string;
  total: number;
  correct: number;
  accuracy: number;
}

export function accuracyByPos(
  attempts: AttemptLike[],
  words: { id: string; pos: string[] }[],
): PosAccuracy[] {
  const posById = new Map(words.map((word) => [word.id, word.pos[0] ?? '其他']));
  const map = new Map<string, PosAccuracy>();
  for (const attempt of attempts) {
    if (attempt.itemType !== 'word') continue;
    const pos = posById.get(attempt.itemId) ?? '其他';
    const row = map.get(pos) ?? { pos, total: 0, correct: 0, accuracy: 0 };
    row.total += 1;
    if (attempt.correct) row.correct += 1;
    map.set(pos, row);
  }
  return [...map.values()]
    .map((row) => ({ ...row, accuracy: row.total === 0 ? 0 : Math.round((row.correct / row.total) * 100) }))
    .filter((row) => row.total >= 3)
    .sort((a, b) => a.accuracy - b.accuracy);
}

export function overallAccuracy(attempts: AttemptLike[]): number {
  if (attempts.length === 0) return 0;
  const correct = attempts.filter((attempt) => attempt.correct).length;
  return Math.round((correct / attempts.length) * 100);
}

export interface MasteryTotals {
  new: number;
  learning: number;
  familiar: number;
  total: number;
}

export function masteryTotals(mastery: Map<string, Mastery>): MasteryTotals {
  const totals: MasteryTotals = { new: 0, learning: 0, familiar: 0, total: 0 };
  for (const value of mastery.values()) {
    totals[value] += 1;
    totals.total += 1;
  }
  return totals;
}
