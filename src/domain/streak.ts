import { addStudyDays, diffStudyDays } from './studyDay';

export const PROTECTION_EVERY = 7;
export const MAX_PROTECTIONS = 2;

export interface StreakResult {
  /** 目前連續天數（僅計有效學習日）。 */
  current: number;
  /** 歷史最長連續天數（考量補救後）。 */
  longest: number;
  /** 剩餘補救次數。 */
  protections: number;
  /** 歷史累計獲得的補救次數。 */
  earnedProtections: number;
  /** 已自動使用補救的日期。 */
  protectedDays: string[];
  /** 目前連續是否已被中斷（最近一次缺席沒補救）。 */
  broken: boolean;
  /** 最近一次中斷的日期。 */
  lastBreakDay: string | null;
  /** 目前連續鏈包含的所有日期（有效日與被補救日）。 */
  currentChain: string[];
}

/**
 * 由「有效學習日集合」計算連續天數與補救。
 * activeDays 為學習日字串（YYYY-MM-DD）集合；today 為今天的學習日。
 * 補救：每連續 7 個有效日獲得 1 次（持有上限 2），缺席一天自動使用。
 */
export function computeStreak(activeDays: Iterable<string>, today: string): StreakResult {
  const active = new Set(activeDays);
  const empty: StreakResult = {
    current: 0,
    longest: 0,
    protections: 0,
    earnedProtections: 0,
    protectedDays: [],
    broken: false,
    lastBreakDay: null,
    currentChain: [],
  };
  if (active.size === 0) return empty;

  const sorted = [...active].sort();
  const firstDay = sorted[0]!;
  if (firstDay > today) return empty;
  // 若最後一個有效日晚於今天（資料異常），仍以今天為界
  const lastActive = [...sorted].reverse().find((day) => day <= today) ?? firstDay;

  const protectedDays: string[] = [];
  let protections = 0;
  let earnedProtections = 0;
  let run = 0;
  let longest = 0;
  let lastBreakDay: string | null = null;
  let broken = false;

  let cursor = firstDay;
  let guard = 0;
  while (cursor <= today && guard++ < 100000) {
    if (active.has(cursor)) {
      run += 1;
      if (run > longest) longest = run;
      if (run % PROTECTION_EVERY === 0) {
        earnedProtections += 1;
        protections = Math.min(MAX_PROTECTIONS, protections + 1);
      }
      broken = false;
    } else if (cursor === today) {
      // 今天還沒結束，不算缺席
    } else if (protections > 0) {
      protections -= 1;
      protectedDays.push(cursor);
    } else {
      run = 0;
      broken = true;
      lastBreakDay = cursor;
    }
    cursor = addStudyDays(cursor, 1);
  }

  // 目前連續：從今天（或昨天）往回數，只計有效日
  let current = 0;
  const chain: string[] = [];
  let back = today;
  if (!active.has(today)) back = addStudyDays(today, -1);
  while (active.has(back) || protectedDays.includes(back)) {
    chain.push(back);
    if (active.has(back)) current += 1;
    back = addStudyDays(back, -1);
  }

  return {
    current,
    longest,
    protections,
    earnedProtections,
    protectedDays,
    broken: current === 0 ? broken : chain.includes(lastActive) ? false : broken,
    lastBreakDay,
    currentChain: chain.reverse(),
  };
}

/** 兩日之間是否連續。 */
export function areConsecutive(a: string, b: string): boolean {
  return Math.abs(diffStudyDays(a, b)) === 1;
}
