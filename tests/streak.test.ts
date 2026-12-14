import { describe, expect, it } from 'vitest';
import { computeStreak } from '../src/domain/streak';
import { studyDayRange } from '../src/domain/studyDay';

describe('computeStreak', () => {
  it('空資料', () => {
    const result = computeStreak([], '2026-03-10');
    expect(result.current).toBe(0);
    expect(result.longest).toBe(0);
    expect(result.protections).toBe(0);
    expect(result.protectedDays).toEqual([]);
  });

  it('連續 3 天，今天也完成', () => {
    const result = computeStreak(['2026-03-08', '2026-03-09', '2026-03-10'], '2026-03-10');
    expect(result.current).toBe(3);
    expect(result.longest).toBe(3);
    expect(result.protections).toBe(0);
    expect(result.broken).toBe(false);
  });

  it('今天尚未完成不算中斷', () => {
    const result = computeStreak(['2026-03-08', '2026-03-09'], '2026-03-10');
    expect(result.current).toBe(2);
    expect(result.broken).toBe(false);
  });

  it('連續 7 天獲得 1 次補救（持有上限 2）', () => {
    const days = studyDayRange('2026-03-01', '2026-03-07');
    const result = computeStreak(days, '2026-03-07');
    expect(result.current).toBe(7);
    expect(result.earnedProtections).toBe(1);
    expect(result.protections).toBe(1);
  });

  it('缺席一天且有補救：連續天數保留並記錄補救日', () => {
    const days = studyDayRange('2026-03-01', '2026-03-07');
    days.push('2026-03-09', '2026-03-10');
    const result = computeStreak(days, '2026-03-10');
    expect(result.current).toBe(9);
    expect(result.protectedDays).toEqual(['2026-03-08']);
    expect(result.protections).toBe(0);
    expect(result.broken).toBe(false);
  });

  it('缺席一天但沒有補救：歸零並記錄中斷日', () => {
    const result = computeStreak(['2026-03-08', '2026-03-10'], '2026-03-10');
    expect(result.current).toBe(1);
    expect(result.longest).toBe(1);
    // 目前的 1 天是在中斷之後重新開始的
    expect(result.broken).toBe(true);
    expect(result.lastBreakDay).toBe('2026-03-09');
  });

  it('缺席超過可用補救次數：歸零', () => {
    const days = studyDayRange('2026-03-01', '2026-03-14');
    days.push('2026-03-18');
    const result = computeStreak(days, '2026-03-18');
    expect(result.earnedProtections).toBe(2);
    expect(result.protections).toBe(0);
    expect(result.current).toBe(1);
    expect(result.longest).toBe(14);
    expect(result.lastBreakDay).toBe('2026-03-17');
  });

  it('跨月與跨年', () => {
    const days = [
      '2025-12-30', '2025-12-31', '2026-01-01', '2026-01-02',
    ];
    const result = computeStreak(days, '2026-01-02');
    expect(result.current).toBe(4);
    const acrossMonth = computeStreak(['2026-02-28', '2026-03-01'], '2026-03-01');
    expect(acrossMonth.current).toBe(2);
  });

  it('保護機制：連續 14 天賺到 2 次，缺席兩天仍保留', () => {
    const days = studyDayRange('2026-03-01', '2026-03-14');
    days.push('2026-03-17');
    const result = computeStreak(days, '2026-03-17');
    expect(result.earnedProtections).toBe(2);
    expect(result.protectedDays).toEqual(['2026-03-15', '2026-03-16']);
    // 兩次補救用掉後，連續天數（僅計有效日）為 15
    expect(result.current).toBe(15);
  });
});
