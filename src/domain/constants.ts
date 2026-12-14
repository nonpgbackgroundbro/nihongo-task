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

/**
 * 同一輪中，單張卡片最多被排回佇列的次數。
 * 規格說 20 分鐘內到期的卡片要排回本輪；若使用者連續按「忘了」，
 * 卡片會不斷回到佇列造成無限循環，因此設定上限（3 次）以保證一輪會結束。
 */
export const MAX_REQUEUE_PER_CARD = 3;
