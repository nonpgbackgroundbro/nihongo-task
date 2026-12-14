import { z } from 'zod';
import { db, getMeta, getSettings, saveSettings, type NihongoDatabase } from './database';
import { SCHEMA_VERSION, type SettingsRecord } from './records';

const directionSchema = z.enum(['jp2zh', 'zh2jp', 'listen', 'read']);
const itemTypeSchema = z.enum(['word', 'counter']);

const cardSchema = z.object({
  key: z.string(),
  itemType: itemTypeSchema,
  itemId: z.string(),
  direction: directionSchema,
  dueAt: z.number(),
  lastReviewAt: z.number().nullable(),
  stability: z.number(),
  difficulty: z.number(),
  scheduledDays: z.number(),
  learningStep: z.number(),
  state: z.enum(['new', 'learning', 'review', 'relearning']),
  reps: z.number(),
  lapses: z.number(),
});

const reviewLogSchema = z.object({
  id: z.number().optional(),
  cardKey: z.string(),
  itemType: itemTypeSchema,
  itemId: z.string(),
  direction: directionSchema,
  grade: z.number(),
  reviewedAt: z.number(),
  studyDay: z.string(),
  wasNew: z.boolean(),
  before: cardSchema,
  revlog: z.unknown(),
  undone: z.boolean().optional(),
});

const attemptSchema = z.object({
  id: z.number().optional(),
  itemType: itemTypeSchema,
  itemId: z.string(),
  itemKey: z.string(),
  mode: z.string(),
  correct: z.boolean(),
  answeredAt: z.number(),
  studyDay: z.string(),
  errorType: z.enum(['meaning', 'reading', 'listening', 'counter']).nullable(),
  fromWrongbook: z.boolean(),
});

const wrongbookSchema = z.object({
  itemKey: z.string(),
  itemType: itemTypeSchema,
  itemId: z.string(),
  errorType: z.enum(['meaning', 'reading', 'listening', 'counter']),
  addedAt: z.number(),
  lastWrongAt: z.number(),
  wrongCount: z.number(),
  streakCorrect: z.number(),
  resolvedAt: z.number().nullable(),
  notes: z.string(),
});

const starSchema = z.object({
  itemKey: z.string(),
  itemType: itemTypeSchema,
  itemId: z.string(),
  addedAt: z.number(),
});

const deckSchema = z.object({
  id: z.string(),
  name: z.string(),
  itemKeys: z.array(z.string()),
  createdAt: z.number(),
  updatedAt: z.number(),
});

export const settingsSchema = z.object({
  id: z.literal(1),
  newPerDay: z.number().int().min(0).max(200),
  reviewPerDay: z.number().int().min(0).max(2000),
  lessonMin: z.number().int().min(1).max(18),
  lessonMax: z.number().int().min(1).max(18),
  enabledDirections: z.array(directionSchema),
  countersEnabled: z.boolean(),
  counterNewPerDay: z.number().int().min(0).max(100),
  showReading: z.boolean(),
  autoplayAudio: z.boolean(),
  speechRate: z.number().min(0.6).max(1),
  theme: z.enum(['system', 'light', 'dark']),
  reduceMotion: z.boolean(),
  desiredRetention: z.number().min(0.8).max(0.95),
  enableShortTerm: z.boolean(),
  enableFuzz: z.boolean(),
  dictationHint: z.boolean(),
  onboardingDone: z.boolean(),
  audioNoticeShown: z.boolean(),
  practiceWordIds: z.array(z.string()).nullable(),
});

export const backupSchema = z.object({
  app: z.literal('nihongo-task'),
  schemaVersion: z.number().int(),
  dataVersion: z.string(),
  exportedAt: z.number(),
  settings: settingsSchema,
  cards: z.array(cardSchema),
  reviewLog: z.array(reviewLogSchema),
  attempts: z.array(attemptSchema),
  wrongbook: z.array(wrongbookSchema),
  stars: z.array(starSchema),
  decks: z.array(deckSchema),
  meta: z.record(z.string(), z.unknown()),
});

export type Backup = z.infer<typeof backupSchema>;

export interface BackupPreview {
  valid: boolean;
  errors: string[];
  counts: Record<string, number>;
  schemaVersion: number | null;
  dataVersion: string | null;
  exportedAt: number | null;
}

export async function buildBackup(database: NihongoDatabase = db, now = new Date()): Promise<Backup> {
  const [settings, meta, cards, reviewLog, attempts, wrongbook, stars, decks] = await Promise.all([
    getSettings(database),
    getMeta(database),
    database.cards.toArray(),
    database.reviewLog.toArray(),
    database.attempts.toArray(),
    database.wrongbook.toArray(),
    database.stars.toArray(),
    database.decks.toArray(),
  ]);
  return {
    app: 'nihongo-task',
    schemaVersion: SCHEMA_VERSION,
    dataVersion: meta.dataVersion,
    exportedAt: now.getTime(),
    settings,
    cards,
    reviewLog,
    attempts,
    wrongbook,
    stars,
    decks,
    meta: { app: meta },
  };
}

export function previewBackup(raw: unknown): BackupPreview {
  const result = backupSchema.safeParse(raw);
  if (!result.success) {
    return {
      valid: false,
      errors: result.error.issues.slice(0, 20).map((issue) => `${issue.path.join('.')}: ${issue.message}`),
      counts: {},
      schemaVersion: null,
      dataVersion: null,
      exportedAt: null,
    };
  }
  const data = result.data;
  const errors: string[] = [];
  if (data.schemaVersion > SCHEMA_VERSION) {
    errors.push(`備份的 schemaVersion (${data.schemaVersion}) 高於本版支援的 ${SCHEMA_VERSION}，請先更新 App。`);
  }
  return {
    valid: errors.length === 0,
    errors,
    counts: {
      cards: data.cards.length,
      reviewLog: data.reviewLog.length,
      attempts: data.attempts.length,
      wrongbook: data.wrongbook.length,
      stars: data.stars.length,
      decks: data.decks.length,
    },
    schemaVersion: data.schemaVersion,
    dataVersion: data.dataVersion,
    exportedAt: data.exportedAt,
  };
}

/** 匯入：驗證通過後覆蓋全部使用者資料。 */
export async function importBackup(
  raw: unknown,
  database: NihongoDatabase = db,
): Promise<{ ok: boolean; errors: string[]; counts: Record<string, number> }> {
  const result = backupSchema.safeParse(raw);
  if (!result.success) {
    return {
      ok: false,
      errors: result.error.issues.slice(0, 20).map((issue) => `${issue.path.join('.')}: ${issue.message}`),
      counts: {},
    };
  }
  const data = result.data;
  if (data.schemaVersion > SCHEMA_VERSION) {
    return { ok: false, errors: ['備份版本高於本 App 支援的版本'], counts: {} };
  }

  await database.transaction(
    'rw',
    [database.cards, database.reviewLog, database.attempts, database.wrongbook, database.stars, database.decks, database.settings, database.meta],
    async () => {
      await database.cards.clear();
      await database.reviewLog.clear();
      await database.attempts.clear();
      await database.wrongbook.clear();
      await database.stars.clear();
      await database.decks.clear();
      await database.cards.bulkPut(data.cards);
      await database.reviewLog.bulkPut(data.reviewLog.map((row) => ({ ...row })));
      await database.attempts.bulkPut(data.attempts.map((row) => ({ ...row })));
      await database.wrongbook.bulkPut(data.wrongbook);
      await database.stars.bulkPut(data.stars);
      await database.decks.bulkPut(data.decks);
      await saveSettings(data.settings as SettingsRecord, database);
      const metaValue = (data.meta.app ?? {}) as Record<string, unknown>;
      await database.meta.put({
        key: 'app',
        value: { ...metaValue, schemaVersion: SCHEMA_VERSION, lastExportAt: metaValue.lastExportAt ?? null },
      });
    },
  );

  return {
    ok: true,
    errors: [],
    counts: {
      cards: data.cards.length,
      reviewLog: data.reviewLog.length,
      attempts: data.attempts.length,
      wrongbook: data.wrongbook.length,
      stars: data.stars.length,
      decks: data.decks.length,
    },
  };
}

