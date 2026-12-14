import { beforeEach, describe, expect, it } from 'vitest';
import { counters, words } from './helpers';
import {
  applyGrade,
  buildQueue,
  createScheduler,
  formatDueLabel,
  fromFsrsCard,
  newCardState,
  previewGrades,
  rollbackGrade,
  toFsrsCard,
  DEFAULT_FSRS_SETTINGS,
  type Scheduler,
} from '../src/domain/srs';
import type { CardState } from '../src/domain/card';
import { isLeech } from '../src/domain/mastery';
import { getStudyDay } from '../src/domain/studyDay';

let scheduler: Scheduler;
beforeEach(async () => {
  scheduler = await createScheduler();
});

const NOW = new Date(2026, 4, 10, 10, 0, 0);

function baseCard(overrides: Partial<CardState> = {}): CardState {
  return { ...newCardState('word', 'L01-0001', 'jp2zh', NOW), ...overrides };
}

describe('FSRS 封裝', () => {
  it('四種評分都有預覽與下次時間文字', () => {
    const card = baseCard({ state: 'review', stability: 5, difficulty: 5, reps: 3, dueAt: NOW.getTime() });
    const previews = previewGrades(scheduler, card, NOW);
    expect(previews).toHaveLength(4);
    for (const preview of previews) {
      expect(preview.dueAt).toBeGreaterThanOrEqual(NOW.getTime());
      expect(preview.label.length).toBeGreaterThan(0);
    }
    expect(previews[0]!.dueAt).toBeLessThan(previews[3]!.dueAt);
  });

  it('round-trip 保留所有欄位', () => {
    const card = baseCard({ state: 'review', stability: 12.5, difficulty: 4.2, reps: 4, lapses: 1, scheduledDays: 12 });
    const round = fromFsrsCard(card, toFsrsCard(card));
    expect(round).toEqual(card);
  });

  it('撤銷完全復原卡片狀態', () => {
    const card = baseCard();
    const graded = applyGrade(scheduler, card, NOW, 3);
    expect(graded.card).not.toEqual(card);
    const restored = rollbackGrade(scheduler, graded.card, graded.revlog);
    expect(restored).toEqual(card);
  });

  it('複習中忘了會累積 lapses，達 6 次成為頑固字（由 mastery 判定）', () => {
    let card = baseCard({ state: 'review', stability: 30, difficulty: 5, reps: 5, dueAt: NOW.getTime() });
    let now = NOW;
    for (let i = 0; i < 6; i += 1) {
      const failed = applyGrade(scheduler, card, now, 1);
      card = failed.card;
      now = new Date(card.dueAt + 1000);
      // 讓卡片重新畢業回複習狀態，才會再次累計 lapses
      let guard = 0;
      while (card.state !== 'review' && guard++ < 10) {
        const passed = applyGrade(scheduler, card, now, 3);
        card = passed.card;
        now = new Date(card.dueAt + 1000);
      }
    }
    expect(card.lapses).toBeGreaterThanOrEqual(6);
    expect(isLeech(card)).toBe(true);
  });

  it('下次時間文字', () => {
    const now = new Date('2026-01-01T00:00:00');
    expect(formatDueLabel(now.getTime() + 30_000, now)).toBe('不到 1 分鐘後');
    expect(formatDueLabel(now.getTime() + 10 * 60_000, now)).toBe('10 分鐘後');
    expect(formatDueLabel(now.getTime() + 3 * 3600_000, now)).toBe('3 小時後');
    expect(formatDueLabel(now.getTime() + 3 * 86400_000, now)).toBe('3 天後');
    expect(formatDueLabel(now.getTime() + 60 * 86400_000, now)).toBe('2 個月後');
    expect(formatDueLabel(now.getTime() - 1000, now)).toBe('現在');
  });
});

describe('佇列建構', () => {
  const settings = {
    newPerDay: 10,
    reviewPerDay: 100,
    enabledDirections: ['jp2zh'] as const,
    lessonMin: 1,
    lessonMax: 18,
    countersEnabled: false,
    counterNewPerDay: 5,
  };

  it('先到期複習（越過期越先）、再新卡', () => {
    const cards: CardState[] = [
      baseCard({ itemId: 'L01-0001', key: 'word:L01-0001:jp2zh', state: 'review', stability: 5, dueAt: NOW.getTime() - 1000 }),
      baseCard({ itemId: 'L01-0002', key: 'word:L01-0002:jp2zh', state: 'review', stability: 5, dueAt: NOW.getTime() - 5000 }),
      baseCard({ itemId: 'L01-0003', key: 'word:L01-0003:jp2zh', state: 'review', stability: 5, dueAt: NOW.getTime() + 5000 }),
    ];
    const queue = buildQueue({
      cards,
      logs: [],
      settings: { ...settings, enabledDirections: [...settings.enabledDirections] },
      words,
      counters,
      now: NOW,
      seed: 'queue',
    });
    expect(queue.due.map((card) => card.itemId)).toEqual(['L01-0002', 'L01-0001']);
    expect(queue.new.length).toBe(10);
    // 引入順序決定性（課數升冪、課內依 id），呈現順序才洗牌
    expect(queue.new.map((item) => item.itemId).sort()).toEqual([
      'L01-0004', 'L01-0005', 'L01-0006', 'L01-0007', 'L01-0008',
      'L01-0009', 'L01-0010', 'L01-0011', 'L01-0012', 'L01-0013',
    ]);
    expect(queue.new.every((item) => item.direction === 'jp2zh')).toBe(true);
  });

  it('每日上限由 reviewLog 計算', () => {
    const today = getStudyDay(NOW);
    const logs = [
      ...Array.from({ length: 99 }, (_, i) => ({ studyDay: today, cardKey: `k${i}`, wasNew: false, itemType: 'word' as const })),
      ...Array.from({ length: 10 }, (_, i) => ({ studyDay: today, cardKey: `n${i}`, wasNew: true, itemType: 'word' as const })),
      { studyDay: '2026-05-09', cardKey: 'yesterday', wasNew: false, itemType: 'word' as const },
    ];
    const cards: CardState[] = Array.from({ length: 5 }, (_, i) =>
      baseCard({ itemId: `L01-000${i + 1}`, key: `word:L01-000${i + 1}:jp2zh`, state: 'review', stability: 3, dueAt: NOW.getTime() - 60_000 }),
    );
    const queue = buildQueue({
      cards,
      logs,
      settings: { ...settings, enabledDirections: [...settings.enabledDirections] },
      words,
      counters,
      now: NOW,
      seed: 'limits',
    });
    expect(queue.used.review).toBe(99);
    expect(queue.reviewRemaining).toBe(1);
    expect(queue.due).toHaveLength(1);
    expect(queue.used.newWords).toBe(10);
    expect(queue.newRemaining).toBe(0);
    expect(queue.new).toHaveLength(0);
  });

  it('課範圍限制新卡來源', () => {
    const queue = buildQueue({
      cards: [],
      logs: [],
      settings: { ...settings, enabledDirections: [...settings.enabledDirections], lessonMin: 3, lessonMax: 3, newPerDay: 5 },
      words,
      counters,
      now: NOW,
      seed: 'range',
    });
    for (const item of queue.new) {
      const word = words.find((entry) => entry.id === item.itemId)!;
      expect(word.lesson).toBe(3);
    }
    expect(queue.new.map((item) => item.itemId).sort()).toEqual(
      words.filter((word) => word.lesson === 3).slice(0, 5).map((word) => word.id).sort(),
    );
  });

  it('量詞加入每日複習時使用獨立上限', () => {
    const queue = buildQueue({
      cards: [],
      logs: [],
      settings: { ...settings, enabledDirections: [...settings.enabledDirections], countersEnabled: true, newPerDay: 0, counterNewPerDay: 5 },
      words,
      counters,
      now: NOW,
      seed: 'counters',
    });
    expect(queue.new).toHaveLength(5);
    expect(queue.new.every((item) => item.itemType === 'counter' && item.direction === 'read')).toBe(true);
  });

  it('啟用新方向時會為已引入單字建立新卡', () => {
    const existing = baseCard({ state: 'review', stability: 10, dueAt: NOW.getTime() + 86400_000 });
    const queue = buildQueue({
      cards: [existing],
      logs: [],
      settings: { ...settings, enabledDirections: ['jp2zh', 'zh2jp'], newPerDay: 3 },
      words,
      counters,
      now: NOW,
      seed: 'newdir',
    });
    // 已引入過的單字（L01-0001 已有 jp2zh 卡）會為新方向建立新卡並進入新卡佇列
    expect(queue.new).toContainEqual({ itemType: 'word', itemId: 'L01-0001', direction: 'zh2jp' });
    expect(queue.new.some((item) => item.direction === 'zh2jp')).toBe(true);
  });

  it('預設參數為 ts-fsrs 預設（目標記憶率 0.9、FSRS-6）', () => {
    expect(scheduler.config.desiredRetention).toEqual({ 1: 0.9, 2: 0.9, 3: 0.9, 4: 0.9 });
    expect(DEFAULT_FSRS_SETTINGS.enableShortTerm).toBe(true);
    expect(DEFAULT_FSRS_SETTINGS.enableFuzz).toBe(false);
  });

  it('20 分鐘內到期的卡片可由呼叫端排回本輪佇列', () => {
    const card = baseCard();
    const graded = applyGrade(scheduler, card, NOW, 1);
    const diff = graded.card.dueAt - NOW.getTime();
    expect(diff).toBeLessThanOrEqual(20 * 60 * 1000);
  });
});
