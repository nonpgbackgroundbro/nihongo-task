/** 跨模組共用常數。 */

/** 錯題本連續答對幾次自動移出。 */
export const WRONGBOOK_RESOLVE_STREAK = 3;

/** 頑固字門檻（lapses）。 */
export const LEECH_LAPSES = 6;

/** 熟悉門檻（stability 天數）。 */
export const FAMILIAR_STABILITY_DAYS = 21;

/** 有效學習日門檻（評分數＋作答數）。 */
export const ACTIVE_DAY_MINIMUM = 5;

/** 匯出提醒門檻。 */
export const EXPORT_REMINDER_DAYS = 14;
export const EXPORT_REMINDER_REVIEWS = 100;

/** 一個學習 session 的張數。 */
export const SESSION_SIZE = 10;

/** 會話內重排時間窗。 */
export const REQUEUE_WINDOW_MS = 20 * 60 * 1000;
