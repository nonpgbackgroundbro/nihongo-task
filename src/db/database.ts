import Dexie, { type Table } from 'dexie';
import {
  DEFAULT_META,
  DEFAULT_SETTINGS,
  SCHEMA_VERSION,
  type AttemptRecord,
  type CardState,
  type DeckRecord,
  type MetaRecord,
  type MetaValues,
  type ReviewLogRecord,
  type SettingsRecord,
  type StarRecord,
  type WrongbookRecord,
} from './records';

export class NihongoDatabase extends Dexie {
  cards!: Table<CardState, string>;
  reviewLog!: Table<ReviewLogRecord, number>;
  attempts!: Table<AttemptRecord, number>;
  wrongbook!: Table<WrongbookRecord, string>;
  stars!: Table<StarRecord, string>;
  decks!: Table<DeckRecord, string>;
  settings!: Table<SettingsRecord, number>;
  meta!: Table<MetaRecord, string>;

  constructor(name = 'nihongo-task') {
    super(name);
    this.version(SCHEMA_VERSION).stores({
      cards: 'key, itemType, itemId, direction, dueAt, state',
      reviewLog: '++id, cardKey, studyDay, reviewedAt, itemKey',
      attempts: '++id, itemKey, studyDay, answeredAt, correct',
      wrongbook: 'itemKey, itemType, itemId, resolvedAt, addedAt, lastWrongAt',
      stars: 'itemKey, itemType, itemId',
      decks: 'id, name, updatedAt',
      settings: 'id',
      meta: 'key',
    });
  }
}

export const db = new NihongoDatabase();

/** 供測試建立獨立資料庫。 */
export function createDatabase(name: string): NihongoDatabase {
  return new NihongoDatabase(name);
}

/**
 * 遷移框架：目前只有 schemaVersion 1。
 * 之後新增版本時，在此加入 this.version(2).stores({...}).upgrade(...)。
 */
export function registerMigrations(database: NihongoDatabase): void {
  void database;
}

export async function initDatabase(database: NihongoDatabase = db): Promise<void> {
  registerMigrations(database);
  await database.open();
  await ensureDefaults(database);
}

export async function ensureDefaults(database: NihongoDatabase = db): Promise<void> {
  const settings = await database.settings.get(1);
  if (!settings) await database.settings.put({ ...DEFAULT_SETTINGS });
  const meta = await database.meta.get('app');
  if (!meta) await database.meta.put({ key: 'app', value: { ...DEFAULT_META } });
}

export async function getSettings(database: NihongoDatabase = db): Promise<SettingsRecord> {
  const settings = await database.settings.get(1);
  return settings ? { ...DEFAULT_SETTINGS, ...settings } : { ...DEFAULT_SETTINGS };
}

export async function saveSettings(
  patch: Partial<SettingsRecord>,
  database: NihongoDatabase = db,
): Promise<SettingsRecord> {
  const current = await getSettings(database);
  const next: SettingsRecord = { ...current, ...patch, id: 1 };
  await database.settings.put(next);
  return next;
}

export async function getMeta(database: NihongoDatabase = db): Promise<MetaValues> {
  const record = await database.meta.get('app');
  return { ...DEFAULT_META, ...((record?.value as Partial<MetaValues>) ?? {}) };
}

export async function saveMeta(
  patch: Partial<MetaValues>,
  database: NihongoDatabase = db,
): Promise<MetaValues> {
  const current = await getMeta(database);
  const next: MetaValues = { ...current, ...patch };
  await database.meta.put({ key: 'app', value: next });
  return next;
}

/** 資料集更新後，已刪除的 id 要能容錯：略過不存在的項目，不崩潰。 */
export function pruneUnknownItems<T extends { itemId: string }>(
  rows: T[],
  knownIds: Set<string>,
): { kept: T[]; removed: T[] } {
  const kept: T[] = [];
  const removed: T[] = [];
  for (const row of rows) {
    if (knownIds.has(row.itemId)) kept.push(row);
    else removed.push(row);
  }
  return { kept, removed };
}
