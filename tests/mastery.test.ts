import { describe, expect, it } from 'vitest';
import { words } from './helpers';
import { newCardState } from '../src/domain/srs';
import type { CardState } from '../src/domain/card';
import { classifyMastery, isLeech, lessonMastery, LEECH_LAPSES } from '../src/domain/mastery';
import type { Direction } from '../src/domain/types';

const NOW = new Date(2026, 4, 10, 10, 0, 0);

function card(direction: Direction, overrides: Partial<CardState> = {}): CardState {
  return { ...newCardState('word', 'L01-0001', direction, NOW), ...overrides };
}

describe('掌握度分類', () => {
  it('未學：沒有任何已評分卡片', () => {
    expect(classifyMastery([], ['jp2zh'])).toBe('new');
    expect(classifyMastery([card('jp2zh')], ['jp2zh'])).toBe('new');
  });

  it('學習中：已評分但 stability < 21 或在學習狀態', () => {
    expect(classifyMastery([card('jp2zh', { reps: 1, state: 'learning', stability: 3 })], ['jp2zh'])).toBe('learning');
    expect(classifyMastery([card('jp2zh', { reps: 3, state: 'review', stability: 10 })], ['jp2zh'])).toBe('learning');
    expect(classifyMastery([card('jp2zh', { reps: 3, state: 'relearning', stability: 40 })], ['jp2zh'])).toBe('learning');
  });

  it('熟悉：所有啟用方向 stability ≥ 21 且不在學習狀態', () => {
    expect(classifyMastery([card('jp2zh', { reps: 5, state: 'review', stability: 21 })], ['jp2zh'])).toBe('familiar');
    expect(classifyMastery([card('jp2zh', { reps: 5, state: 'review', stability: 40 })], ['jp2zh', 'zh2jp'])).toBe('learning');
    expect(
      classifyMastery(
        [
          card('jp2zh', { reps: 5, state: 'review', stability: 40 }),
          card('zh2jp', { reps: 5, state: 'review', stability: 25 }),
        ],
        ['jp2zh', 'zh2jp'],
      ),
    ).toBe('familiar');
  });

  it('頑固字以 lapses >= 6 判定', () => {
    expect(isLeech(card('jp2zh', { lapses: LEECH_LAPSES - 1 }))).toBe(false);
    expect(isLeech(card('jp2zh', { lapses: LEECH_LAPSES }))).toBe(true);
  });
});

describe('熟練度地圖', () => {
  it('18 課都有資料且百分比正確', () => {
    const cardsByWord = new Map<string, CardState[]>();
    // 第 1 課第 1 字熟悉，其餘未學
    const first = words.find((word) => word.lesson === 1)!;
    cardsByWord.set(first.id, [card('jp2zh', { reps: 4, state: 'review', stability: 30 })]);
    const rows = lessonMastery(words, cardsByWord, ['jp2zh']);
    expect(rows).toHaveLength(18);
    const lessonOne = rows.find((row) => row.lesson === 1)!;
    expect(lessonOne.total).toBe(words.filter((word) => word.lesson === 1).length);
    expect(lessonOne.familiar).toBe(1);
    expect(lessonOne.familiarPercent).toBe(Math.round((1 / lessonOne.total) * 100));
    const sum = rows.reduce((total, row) => total + row.total, 0);
    expect(sum).toBe(1119);
  });
});
