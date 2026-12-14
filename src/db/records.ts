import type { CardState } from '../domain/card';
import type { Direction, ErrorType, ItemType } from '../domain/types';

export const SCHEMA_VERSION = 1;

export interface ReviewLogRecord {
  id?: number;
  cardKey: string;
  itemType: ItemType;
  itemId: string;
  direction: Direction;
  grade: number;
  reviewedAt: number;
  studyDay: string;
  /** 評分前是否為新卡（用於每日新卡上限）。 */
  wasNew: boolean;
  /** 評分前的卡片快照（撤銷用）。 */
  before: CardState;
  /** 評分後的 ts-fsrs revlog（保留原始紀錄）。 */
  revlog: unknown;
  /** 已撤銷的紀錄不刪除，僅標記，保持只追加語意。 */
  undone?: boolean;
}

export interface AttemptRecord {
  id?: number;
  itemType: ItemType;
  itemId: string;
  itemKey: string;
  mode: string;
  correct: boolean;
  answeredAt: number;
  studyDay: string;
  errorType: ErrorType | null;
  /** 是否為錯題本練習。 */
  fromWrongbook: boolean;
}

export interface WrongbookRecord {
  itemKey: string;
  itemType: ItemType;
  itemId: string;
  errorType: ErrorType;
  addedAt: number;
  lastWrongAt: number;
  wrongCount: number;
  /** 連續答對次數，達 3 次自動移出。 */
  streakCorrect: number;
  resolvedAt: number | null;
  notes: string;
}

export interface StarRecord {
  itemKey: string;
  itemType: ItemType;
  itemId: string;
  addedAt: number;
}

export interface DeckRecord {
  id: string;
  name: string;
  itemKeys: string[];
  createdAt: number;
  updatedAt: number;
}

export interface SettingsRecord {
  id: 1;
  newPerDay: number;
  reviewPerDay: number;
  lessonMin: number;
  lessonMax: number;
  enabledDirections: Direction[];
  countersEnabled: boolean;
  counterNewPerDay: number;
  showReading: boolean;
  autoplayAudio: boolean;
  speechRate: number;
  theme: 'system' | 'light' | 'dark';
  reduceMotion: boolean;
  desiredRetention: number;
  enableShortTerm: boolean;
  enableFuzz: boolean;
  dictationHint: boolean;
  onboardingDone: boolean;
  audioNoticeShown: boolean;
  /** 練習預設範圍。 */
  practiceWordIds: string[] | null;
}

export interface MetaRecord {
  key: string;
  value: unknown;
}

export const DEFAULT_SETTINGS: SettingsRecord = {
  id: 1,
  newPerDay: 10,
  reviewPerDay: 100,
  lessonMin: 1,
  lessonMax: 18,
  enabledDirections: ['jp2zh'],
  countersEnabled: false,
  counterNewPerDay: 5,
  showReading: true,
  autoplayAudio: false,
  speechRate: 1,
  theme: 'system',
  reduceMotion: false,
  desiredRetention: 0.9,
  enableShortTerm: true,
  enableFuzz: false,
  dictationHint: false,
  onboardingDone: false,
  audioNoticeShown: false,
  practiceWordIds: null,
};

export interface MetaValues {
  schemaVersion: number;
  dataVersion: string;
  lastExportAt: number | null;
  protectionsBalance: number;
  sessionCount: number;
  lastStudyDay: string | null;
}

export const DEFAULT_META: MetaValues = {
  schemaVersion: SCHEMA_VERSION,
  dataVersion: '',
  lastExportAt: null,
  protectionsBalance: 0,
  sessionCount: 0,
  lastStudyDay: null,
};

export type { CardState };
