import type { ErrorType } from '../../domain/types';

export { activeDays, dailyActivity } from '../../domain/stats';
export type { AttemptLike, LogLike, DayActivity } from '../../domain/stats';


export const ERROR_TYPE_LABEL: Record<ErrorType, string> = {
  meaning: '字義',
  reading: '讀音',
  listening: '聽力',
  counter: '量詞',
};
