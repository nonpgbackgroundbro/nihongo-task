import { cardKey, type CardState } from '../domain/card';
import { getStudyDay } from '../domain/studyDay';
import { applyGrade, type Scheduler } from '../domain/srs';
import type { Direction, ErrorType, GradeValue, ItemType } from '../domain/types';
import { db, type NihongoDatabase } from './database';
import type { AttemptRecord, WrongbookRecord } from './records';
import { WRONGBOOK_RESOLVE_STREAK } from '../domain/constants';

/** ts-fsrs 的 revlog 含 Date；轉成純量以保證匯出／匯入完全一致。 */
export function serializeRevlog(value: unknown): unknown {
  if (value instanceof Date) return value.getTime();
  if (Array.isArray(value)) return value.map(serializeRevlog);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      out[key] = serializeRevlog(entry);
    }
    return out;
  }
  return value;
}

export interface GradeInput {
  card: CardState;
  grade: GradeValue;
  now: Date;
  scheduler: Scheduler;
}

/** 評分：立即寫入卡片與 reviewLog。 */
export async function gradeCard(
  input: GradeInput,
  database: NihongoDatabase = db,
): Promise<{ card: CardState; logId: number }> {
  const { card, grade, now, scheduler } = input;
  const graded = applyGrade(scheduler, card, now, grade);
  const logRecord = {
    cardKey: card.key,
    itemType: card.itemType,
    itemId: card.itemId,
    direction: card.direction,
    grade,
    reviewedAt: now.getTime(),
    studyDay: getStudyDay(now),
    wasNew: card.state === 'new' && card.reps === 0,
    before: card,
    revlog: serializeRevlog(graded.revlog),
    undone: false,
  };
  const logId = await database.transaction('rw', database.cards, database.reviewLog, async () => {
    await database.cards.put(graded.card);
    return (await database.reviewLog.add(logRecord)) as number;
  });
  return { card: graded.card, logId };
}

/** 撤銷上一張評分：還原卡片並標記該筆 log 為已撤銷。 */
export async function undoLastReview(
  database: NihongoDatabase = db,
): Promise<{ card: CardState; logId: number } | null> {
  return database.transaction('rw', database.cards, database.reviewLog, async () => {
    const logs = await database.reviewLog.orderBy('reviewedAt').reverse().limit(20).toArray();
    const last = logs.find((log) => !log.undone);
    if (!last || last.id === undefined) return null;
    const current = await database.cards.get(last.cardKey);
    if (current) await database.cards.put(last.before);
    else await database.cards.put(last.before);
    await database.reviewLog.update(last.id, { undone: true });
    return { card: last.before, logId: last.id };
  });
}

export interface AttemptInput {
  itemType: ItemType;
  itemId: string;
  mode: string;
  correct: boolean;
  now: Date;
  errorType: ErrorType | null;
  fromWrongbook?: boolean;
}

/** 練習作答：寫入 attempts，答錯加入錯題本，錯題本練習連續答對 3 次自動移出。 */
export async function recordAttempt(
  input: AttemptInput,
  database: NihongoDatabase = db,
): Promise<{ wrongbook: WrongbookRecord | null; resolved: boolean }> {
  const itemKey = `${input.itemType}:${input.itemId}`;
  const studyDay = getStudyDay(input.now);
  const record: AttemptRecord = {
    itemType: input.itemType,
    itemId: input.itemId,
    itemKey,
    mode: input.mode,
    correct: input.correct,
    answeredAt: input.now.getTime(),
    studyDay,
    errorType: input.correct ? null : input.errorType,
    fromWrongbook: input.fromWrongbook ?? false,
  };

  return database.transaction('rw', database.attempts, database.wrongbook, async () => {
    await database.attempts.add(record);
    const existing = await database.wrongbook.get(itemKey);

    if (!input.correct) {
      const next: WrongbookRecord = existing
        ? {
            ...existing,
            errorType: input.errorType ?? existing.errorType,
            lastWrongAt: input.now.getTime(),
            wrongCount: existing.wrongCount + 1,
            streakCorrect: 0,
            resolvedAt: null,
          }
        : {
            itemKey,
            itemType: input.itemType,
            itemId: input.itemId,
            errorType: input.errorType ?? 'meaning',
            addedAt: input.now.getTime(),
            lastWrongAt: input.now.getTime(),
            wrongCount: 1,
            streakCorrect: 0,
            resolvedAt: null,
            notes: '',
          };
      await database.wrongbook.put(next);
      return { wrongbook: next, resolved: false };
    }

    if (!existing || existing.resolvedAt !== null) return { wrongbook: existing ?? null, resolved: false };

    const streakCorrect = existing.streakCorrect + 1;
    if (streakCorrect >= WRONGBOOK_RESOLVE_STREAK) {
      const resolved: WrongbookRecord = { ...existing, streakCorrect, resolvedAt: input.now.getTime() };
      await database.wrongbook.put(resolved);
      return { wrongbook: resolved, resolved: true };
    }
    const updated: WrongbookRecord = { ...existing, streakCorrect };
    await database.wrongbook.put(updated);
    return { wrongbook: updated, resolved: false };
  });
}

/** 從卡片直接加入錯題本。 */
export async function addToWrongbook(
  itemType: ItemType,
  itemId: string,
  errorType: ErrorType,
  now: Date,
  database: NihongoDatabase = db,
): Promise<WrongbookRecord> {
  const itemKey = `${itemType}:${itemId}`;
  const existing = await database.wrongbook.get(itemKey);
  const next: WrongbookRecord = existing
    ? { ...existing, resolvedAt: null, errorType, lastWrongAt: now.getTime() }
    : {
        itemKey,
        itemType,
        itemId,
        errorType,
        addedAt: now.getTime(),
        lastWrongAt: now.getTime(),
        wrongCount: 0,
        streakCorrect: 0,
        resolvedAt: null,
        notes: '手動加入',
      };
  await database.wrongbook.put(next);
  return next;
}

export async function getWrongbook(
  options: { includeResolved?: boolean; errorType?: ErrorType } = {},
  database: NihongoDatabase = db,
): Promise<WrongbookRecord[]> {
  let rows = await database.wrongbook.orderBy('lastWrongAt').reverse().toArray();
  if (!options.includeResolved) rows = rows.filter((row) => row.resolvedAt === null);
  if (options.errorType) rows = rows.filter((row) => row.errorType === options.errorType);
  return rows;
}

export async function toggleStar(
  itemType: ItemType,
  itemId: string,
  now: Date,
  database: NihongoDatabase = db,
): Promise<boolean> {
  const itemKey = `${itemType}:${itemId}`;
  const existing = await database.stars.get(itemKey);
  if (existing) {
    await database.stars.delete(itemKey);
    return false;
  }
  await database.stars.put({ itemKey, itemType, itemId, addedAt: now.getTime() });
  return true;
}

export async function getStarKeys(database: NihongoDatabase = db): Promise<Set<string>> {
  const rows = await database.stars.toArray();
  return new Set(rows.map((row) => row.itemKey));
}

export interface DeckInput {
  name: string;
  itemKeys: string[];
}

export function createDeckRecord(input: DeckInput, now: Date, id: string) {
  return {
    id,
    name: input.name,
    itemKeys: [...new Set(input.itemKeys)],
    createdAt: now.getTime(),
    updatedAt: now.getTime(),
  };
}

export async function saveDeck(
  deck: { id: string; name: string; itemKeys: string[]; createdAt: number; updatedAt: number },
  database: NihongoDatabase = db,
) {
  await database.decks.put(deck);
  return deck;
}

export async function deleteDeck(id: string, database: NihongoDatabase = db) {
  await database.decks.delete(id);
}

export async function listDecks(database: NihongoDatabase = db) {
  return database.decks.orderBy('updatedAt').reverse().toArray();
}

export async function getCards(database: NihongoDatabase = db): Promise<CardState[]> {
  return database.cards.toArray();
}

export async function getReviews(
  database: NihongoDatabase = db,
  limit?: number,
): Promise<import('./records').ReviewLogRecord[]> {
  const collection = database.reviewLog.orderBy('reviewedAt').reverse();
  const rows = limit ? await collection.limit(limit).toArray() : await collection.toArray();
  return rows.filter((row) => !row.undone);
}

export async function getAttempts(database: NihongoDatabase = db): Promise<AttemptRecord[]> {
  return database.attempts.toArray();
}

export async function ensureCard(
  itemType: ItemType,
  itemId: string,
  direction: Direction,
  now: Date,
  database: NihongoDatabase = db,
): Promise<CardState> {
  const key = cardKey(itemType, itemId, direction);
  const existing = await database.cards.get(key);
  if (existing) return existing;
  const fresh: CardState = {
    key,
    itemType,
    itemId,
    direction,
    dueAt: now.getTime(),
    lastReviewAt: null,
    stability: 0,
    difficulty: 0,
    scheduledDays: 0,
    learningStep: 0,
    state: 'new',
    reps: 0,
    lapses: 0,
  };
  await database.cards.put(fresh);
  return fresh;
}

/**
 * 清除全部「使用者資料」。設定與 meta 的版本資訊會保留：
 * 設定是偏好而非學習資料，且使用者已看過的引導不應重來。
 */
export async function clearAllData(database: NihongoDatabase = db): Promise<void> {
  const { getMeta, saveMeta, ensureDefaults } = await import('./database');
  const meta = await getMeta(database);
  await database.transaction(
    'rw',
    [database.cards, database.reviewLog, database.attempts, database.wrongbook, database.stars, database.decks, database.meta],
    async () => {
      await Promise.all([
        database.cards.clear(),
        database.reviewLog.clear(),
        database.attempts.clear(),
        database.wrongbook.clear(),
        database.stars.clear(),
        database.decks.clear(),
        database.meta.clear(),
      ]);
    },
  );
  await ensureDefaults(database);
  await saveMeta(
    {
      schemaVersion: meta.schemaVersion,
      dataVersion: meta.dataVersion,
      lastExportAt: null,
      protectionsBalance: 0,
      sessionCount: 0,
      lastStudyDay: null,
    },
    database,
  );
}
