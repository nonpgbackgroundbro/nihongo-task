import { describe, expect, it } from 'vitest';
import {
  addStudyDays,
  diffStudyDays,
  getStudyDay,
  studyDayEnd,
  studyDayRange,
  studyDayStart,
} from '../src/domain/studyDay';

describe('getStudyDay', () => {
  it('04:00 換日：03:59 算前一天', () => {
    expect(getStudyDay(new Date(2026, 2, 1, 3, 59, 0))).toBe('2026-02-28');
    expect(getStudyDay(new Date(2026, 2, 1, 4, 0, 0))).toBe('2026-03-01');
    expect(getStudyDay(new Date(2026, 2, 1, 4, 0, 1))).toBe('2026-03-01');
    expect(getStudyDay(new Date(2026, 2, 1, 23, 59, 59))).toBe('2026-03-01');
    expect(getStudyDay(new Date(2026, 2, 2, 3, 59, 59))).toBe('2026-03-01');
  });

  it('跨月與跨年邊界', () => {
    expect(getStudyDay(new Date(2026, 0, 1, 2, 30))).toBe('2025-12-31');
    expect(getStudyDay(new Date(2026, 0, 1, 4, 0))).toBe('2026-01-01');
    expect(getStudyDay(new Date(2026, 11, 31, 23, 0))).toBe('2026-12-31');
    expect(getStudyDay(new Date(2027, 0, 1, 1, 0))).toBe('2026-12-31');
    expect(getStudyDay(new Date(2028, 1, 29, 12, 0))).toBe('2028-02-29');
    expect(getStudyDay(new Date(2026, 1, 28, 12, 0))).toBe('2026-02-28');
  });

  it('studyDayStart / studyDayEnd 與換日一致', () => {
    const start = studyDayStart('2026-03-01');
    expect(start.getHours()).toBe(4);
    expect(getStudyDay(start)).toBe('2026-03-01');
    expect(getStudyDay(new Date(studyDayEnd('2026-03-01').getTime() - 1))).toBe('2026-03-01');
    expect(getStudyDay(studyDayEnd('2026-03-01'))).toBe('2026-03-02');
  });

  it('加減與距離', () => {
    expect(addStudyDays('2026-03-01', 1)).toBe('2026-03-02');
    expect(addStudyDays('2026-02-28', 1)).toBe('2026-03-01');
    expect(addStudyDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addStudyDays('2026-01-01', -1)).toBe('2025-12-31');
    expect(diffStudyDays('2027-01-01', '2026-12-31')).toBe(1);
    expect(diffStudyDays('2026-03-01', '2026-02-01')).toBe(28);
    expect(studyDayRange('2026-02-27', '2026-03-02')).toEqual([
      '2026-02-27', '2026-02-28', '2026-03-01', '2026-03-02',
    ]);
  });
});
