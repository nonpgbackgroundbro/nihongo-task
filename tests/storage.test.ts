import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createDatabase,
  ensureDefaults,
  getMeta,
  getSettings,
  pruneUnknownItems,
  saveMeta,
  saveSettings,
  type NihongoDatabase,
} from '../src/db/database';
import {
  clearAllData,
  ensureCard,
  getCards,
  getReviews,
  getWrongbook,
  gradeCard,
  recordAttempt,
  toggleStar,
  undoLastReview,
  listDecks,
  saveDeck,
  deleteDeck,
  createDeckRecord,
} from '../src/db/repository';
import { buildBackup, importBackup, previewBackup } from '../src/db/backup';
import { DEFAULT_META, DEFAULT_SETTINGS, SCHEMA_VERSION } from '../src/db/records';
import { createScheduler, type Scheduler } from '../src/domain/srs';

let database: NihongoDatabase;
let scheduler: Scheduler;
const NOW = new Date(2026, 4, 10, 10, 0, 0);

beforeEach(async () => {
  database = createDatabase(`test-${Math.random().toString(36).slice(2)}`);
  await database.open();
  await ensureDefaults(database);
  scheduler = await createScheduler();
});

afterEach(async () => {
  await database.delete();
});

describe('資料庫初始化與設定', () => {
  it('預設設定與 meta', async () => {
    const settings = await getSettings(database);
    expect(settings.newPerDay).toBe(10);
    expect(settings.reviewPerDay).toBe(100);
    expect(settings.enabledDirections).toEqual(['jp2zh']);
    expect(settings.countersEnabled).toBe(false);
    expect(settings.desiredRetention).toBeCloseTo(0.9);
    const meta = await getMeta(database);
    expect(meta.schemaVersion).toBe(SCHEMA_VERSION);
    expect(meta.lastExportAt).toBeNull();
  });

  it('部分更新保留其他欄位', async () => {
    await saveSettings({ newPerDay: 25, theme: 'dark' }, database);
    const settings = await getSettings(database);
    expect(settings.newPerDay).toBe(25);
    expect(settings.theme).toBe('dark');
    expect(settings.reviewPerDay).toBe(DEFAULT_SETTINGS.reviewPerDay);
  });

  it('meta 寫入', async () => {
    await saveMeta({ lastExportAt: 123, protectionsBalance: 2 }, database);
    const meta = await getMeta(database);
    expect(meta.lastExportAt).toBe(123);
    expect(meta.protectionsBalance).toBe(2);
    expect(meta.schemaVersion).toBe(DEFAULT_META.schemaVersion);
  });

  it('空遷移框架可註冊且不影響讀寫', async () => {
    const { registerMigrations } = await import('../src/db/database');
    expect(() => registerMigrations(database)).not.toThrow();
    await saveSettings({ newPerDay: 5 }, database);
    expect((await getSettings(database)).newPerDay).toBe(5);
  });
});

describe('評分與撤銷', () => {
  it('評分立即寫入卡片與 reviewLog', async () => {
    const card = await ensureCard('word', 'L01-0001', 'jp2zh', NOW, database);
    const result = await gradeCard({ card, grade: 3, now: NOW, scheduler }, database);
    expect(result.logId).toBeGreaterThan(0);
    const cards = await getCards(database);
    expect(cards).toHaveLength(1);
    expect(cards[0]!.reps).toBe(1);
    const logs = await getReviews(database);
    expect(logs).toHaveLength(1);
    expect(logs[0]!.wasNew).toBe(true);
    expect(logs[0]!.studyDay).toBe('2026-05-10');
  });

  it('撤銷還原卡片並移除 log（標記 undone）', async () => {
    const card = await ensureCard('word', 'L01-0001', 'jp2zh', NOW, database);
    const graded = await gradeCard({ card, grade: 1, now: NOW, scheduler }, database);
    expect(graded.card).not.toEqual(card);
    const undone = await undoLastReview(database);
    expect(undone).not.toBeNull();
    const cards = await getCards(database);
    expect(cards[0]).toEqual(card);
    expect(await getReviews(database)).toHaveLength(0);
  });

  it('沒有可撤銷的紀錄時回傳 null', async () => {
    expect(await undoLastReview(database)).toBeNull();
  });

  it('ensureCard 為新方向建立新卡', async () => {
    const first = await ensureCard('word', 'L01-0001', 'jp2zh', NOW, database);
    const second = await ensureCard('word', 'L01-0001', 'jp2zh', NOW, database);
    const third = await ensureCard('word', 'L01-0001', 'zh2jp', NOW, database);
    expect(second).toEqual(first);
    expect(third.direction).toBe('zh2jp');
    expect(await getCards(database)).toHaveLength(2);
  });
});

describe('練習與錯題本', () => {
  it('答錯加入錯題本，連續答對 3 次移出且歷史保留', async () => {
    await recordAttempt(
      { itemType: 'word', itemId: 'L01-0002', mode: 'jp2zh', correct: false, now: NOW, errorType: 'meaning' },
      database,
    );
    let wrongbook = await getWrongbook({}, database);
    expect(wrongbook).toHaveLength(1);
    expect(wrongbook[0]!.errorType).toBe('meaning');
    expect(wrongbook[0]!.streakCorrect).toBe(0);

    for (let i = 1; i <= 2; i += 1) {
      await recordAttempt(
        { itemType: 'word', itemId: 'L01-0002', mode: 'jp2zh', correct: true, now: NOW, errorType: null, fromWrongbook: true },
        database,
      );
      wrongbook = await getWrongbook({}, database);
      expect(wrongbook).toHaveLength(1);
      expect(wrongbook[0]!.streakCorrect).toBe(i);
    }

    await recordAttempt(
      { itemType: 'word', itemId: 'L01-0002', mode: 'jp2zh', correct: true, now: NOW, errorType: null, fromWrongbook: true },
      database,
    );
    expect(await getWrongbook({}, database)).toHaveLength(0);
    const history = await getWrongbook({ includeResolved: true }, database);
    expect(history).toHaveLength(1);
    expect(history[0]!.resolvedAt).not.toBeNull();
  });

  it('再次答錯會中斷連續答對並重新計數', async () => {
    await recordAttempt({ itemType: 'word', itemId: 'L01-0002', mode: 'jp2zh', correct: false, now: NOW, errorType: 'meaning' }, database);
    await recordAttempt({ itemType: 'word', itemId: 'L01-0002', mode: 'jp2zh', correct: true, now: NOW, errorType: null }, database);
    await recordAttempt({ itemType: 'word', itemId: 'L01-0002', mode: 'jp2zh', correct: false, now: NOW, errorType: 'reading' }, database);
    const wrongbook = await getWrongbook({}, database);
    expect(wrongbook[0]!.streakCorrect).toBe(0);
    expect(wrongbook[0]!.wrongCount).toBe(2);
    expect(wrongbook[0]!.errorType).toBe('reading');
  });

  it('可依錯誤類型篩選', async () => {
    await recordAttempt({ itemType: 'word', itemId: 'L01-0002', mode: 'jp2zh', correct: false, now: NOW, errorType: 'meaning' }, database);
    await recordAttempt({ itemType: 'counter', itemId: 'C-0001', mode: 'counter-read', correct: false, now: NOW, errorType: 'counter' }, database);
    expect(await getWrongbook({ errorType: 'counter' }, database)).toHaveLength(1);
  });
});

describe('收藏與牌組', () => {
  it('切換收藏', async () => {
    expect(await toggleStar('word', 'L01-0003', NOW, database)).toBe(true);
    expect(await toggleStar('word', 'L01-0003', NOW, database)).toBe(false);
  });

  it('牌組建立、改名、刪除', async () => {
    const deck = createDeckRecord({ name: '第一牌組', itemKeys: ['word:L01-0001', 'word:L01-0001', 'word:L01-0002'] }, NOW, 'd1');
    expect(deck.itemKeys).toHaveLength(2);
    await saveDeck(deck, database);
    await saveDeck({ ...deck, name: '改名後', updatedAt: NOW.getTime() + 1000 }, database);
    const decks = await listDecks(database);
    expect(decks).toHaveLength(1);
    expect(decks[0]!.name).toBe('改名後');
    await deleteDeck('d1', database);
    expect(await listDecks(database)).toHaveLength(0);
  });
});

describe('匯出與匯入', () => {
  it('匯出→清空→匯入，資料完全一致', async () => {
    const card = await ensureCard('word', 'L01-0001', 'jp2zh', NOW, database);
    await gradeCard({ card, grade: 3, now: NOW, scheduler }, database);
    await recordAttempt({ itemType: 'word', itemId: 'L01-0002', mode: 'jp2zh', correct: false, now: NOW, errorType: 'meaning' }, database);
    await toggleStar('word', 'L01-0003', NOW, database);
    await saveDeck(createDeckRecord({ name: 'D', itemKeys: ['word:L01-0001'] }, NOW, 'd1'), database);
    await saveSettings({ newPerDay: 25, theme: 'dark' }, database);
    await saveMeta({ lastExportAt: 999 }, database);

    const backup = await buildBackup(database, NOW);
    const before = {
      cards: await getCards(database),
      reviews: await getReviews(database),
      attempts: await database.attempts.toArray(),
      wrongbook: await getWrongbook({ includeResolved: true }, database),
      stars: await database.stars.toArray(),
      decks: await database.decks.toArray(),
      settings: await getSettings(database),
      meta: await getMeta(database),
    };

    await clearAllData(database);
    expect(await getCards(database)).toHaveLength(0);
    // 設定屬於偏好而非學習資料，清除後保留
    expect((await getSettings(database)).newPerDay).toBe(25);
    expect((await getMeta(database)).lastExportAt).toBeNull();

    const result = await importBackup(JSON.parse(JSON.stringify(backup)), database);
    expect(result.ok).toBe(true);
    expect(result.counts.cards).toBe(1);

    expect(await getCards(database)).toEqual(before.cards);
    expect(await getReviews(database)).toEqual(before.reviews);
    expect(await database.attempts.toArray()).toEqual(before.attempts);
    expect(await getWrongbook({ includeResolved: true }, database)).toEqual(before.wrongbook);
    expect(await database.stars.toArray()).toEqual(before.stars);
    expect(await database.decks.toArray()).toEqual(before.decks);
    expect(await getSettings(database)).toEqual(before.settings);
    expect(await getMeta(database)).toEqual(before.meta);
  });

  it('匯入前的 schema 驗證與筆數預覽', async () => {
    const card = await ensureCard('word', 'L01-0001', 'jp2zh', NOW, database);
    await gradeCard({ card, grade: 3, now: NOW, scheduler }, database);
    const backup = await buildBackup(database, NOW);
    const preview = previewBackup(backup);
    expect(preview.valid).toBe(true);
    expect(preview.counts.cards).toBe(1);
    expect(preview.counts.reviewLog).toBe(1);

    const invalid = previewBackup({ app: 'nihongo-task', cards: 'nope' });
    expect(invalid.valid).toBe(false);
    expect(invalid.errors.length).toBeGreaterThan(0);
    expect(invalid.counts).toEqual({});
  });

  it('拒絕高於支援版本的備份', async () => {
    const backup = await buildBackup(database, NOW);
    const result = await importBackup({ ...backup, schemaVersion: SCHEMA_VERSION + 1 }, database);
    expect(result.ok).toBe(false);
    expect(result.errors[0]).toContain('版本');
  });

  it('拒絕損壞的備份且不破壞現有資料', async () => {
    const card = await ensureCard('word', 'L01-0001', 'jp2zh', NOW, database);
    await gradeCard({ card, grade: 3, now: NOW, scheduler }, database);
    const result = await importBackup({ app: 'nihongo-task', schemaVersion: 1, cards: [{ bad: true }] }, database);
    expect(result.ok).toBe(false);
    expect(await getCards(database)).toHaveLength(1);
  });
});

describe('資料集更新容錯', () => {
  it('已刪除的 id 會被略過', () => {
    const { kept, removed } = pruneUnknownItems(
      [
        { itemId: 'L01-0001', v: 1 },
        { itemId: 'GONE-9999', v: 2 },
      ],
      new Set(['L01-0001']),
    );
    expect(kept.map((row) => row.itemId)).toEqual(['L01-0001']);
    expect(removed.map((row) => row.itemId)).toEqual(['GONE-9999']);
  });
});
