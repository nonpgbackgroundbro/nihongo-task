/** 學習日：當地時間 04:00 換日。 */

export const STUDY_DAY_START_HOUR = 4;

const pad = (n: number) => String(n).padStart(2, '0');

/** 取得某個時間點所屬的學習日（YYYY-MM-DD）。 */
export function getStudyDay(date: Date, startHour: number = STUDY_DAY_START_HOUR): string {
  const shifted = new Date(date.getTime() - startHour * 60 * 60 * 1000);
  return `${shifted.getFullYear()}-${pad(shifted.getMonth() + 1)}-${pad(shifted.getDate())}`;
}

/** 學習日的起點（當地時間 04:00）。 */
export function studyDayStart(studyDay: string, startHour: number = STUDY_DAY_START_HOUR): Date {
  const [y, m, d] = studyDay.split('-').map(Number);
  return new Date(y!, m! - 1, d!, startHour, 0, 0, 0);
}

/** 學習日的終點（下一個學習日起點，即隔日 04:00）。 */
export function studyDayEnd(studyDay: string, startHour: number = STUDY_DAY_START_HOUR): Date {
  const start = studyDayStart(studyDay, startHour);
  return new Date(start.getTime() + 24 * 60 * 60 * 1000);
}

/** 以學習日為單位加減天數。 */
export function addStudyDays(studyDay: string, delta: number): string {
  const [y, m, d] = studyDay.split('-').map(Number);
  const date = new Date(y!, m! - 1, d!);
  date.setDate(date.getDate() + delta);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** 兩個學習日相差幾天（a - b）。 */
export function diffStudyDays(a: string, b: string): number {
  const parse = (s: string) => {
    const [y, m, d] = s.split('-').map(Number);
    return Date.UTC(y!, m! - 1, d!);
  };
  return Math.round((parse(a) - parse(b)) / (24 * 60 * 60 * 1000));
}

/** 產生 [from, to] 之間（含頭尾）的學習日清單。 */
export function studyDayRange(from: string, to: string): string[] {
  const out: string[] = [];
  let cursor = from;
  let guard = 0;
  while (cursor <= to && guard++ < 100000) {
    out.push(cursor);
    cursor = addStudyDays(cursor, 1);
  }
  return out;
}
