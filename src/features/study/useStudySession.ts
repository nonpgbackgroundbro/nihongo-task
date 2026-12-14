import { useCallback, useMemo, useRef, useState } from 'react';
import type { CardState } from '../../domain/card';
import type { Direction, GradeValue, ItemType } from '../../domain/types';
import { buildQueue, REQUEUE_WITHIN_MS, type NewQueueItem, type QueueResult } from '../../domain/srs';
import { gradeCard, ensureCard, undoLastReview } from '../../db/repository';
import { useStore } from '../../app/store';
import { MAX_REQUEUE_PER_CARD, SESSION_SIZE } from '../../domain/constants';
import { getStudyDay } from '../../domain/studyDay';

export interface SessionItem {
  itemType: ItemType;
  itemId: string;
  direction: Direction;
  card: CardState;
}

export interface SessionSummary {
  reviewed: number;
  again: number;
  hard: number;
  good: number;
  easy: number;
  newLearned: number;
  total: number;
  accuracy: number;
  nextDueDistribution: { label: string; count: number }[];
}

interface Snapshot {
  items: SessionItem[];
  index: number;
}

export function useStudySession() {
  const { dataset, settings, cards, logs, scheduler, refresh, updateMeta, meta } = useStore();
  const [items, setItems] = useState<SessionItem[] | null>(null);
  const [index, setIndex] = useState(0);
  const [summary, setSummary] = useState<SessionSummary | null>(null);
  const [canUndo, setCanUndo] = useState(false);
  const counters = useRef({ again: 0, hard: 0, good: 0, easy: 0, newLearned: 0 });
  const dueBuckets = useRef<Map<string, number>>(new Map());
  const history = useRef<Snapshot[]>([]);
  /** 每張卡片在同一輪最多被排回佇列的次數，避免「忘了」無限循環。 */
  const requeues = useRef<Map<string, number>>(new Map());
  const historyCounters = useRef<(typeof counters.current)[]>([]);

  const queuePreview = useMemo<QueueResult | null>(() => {
    if (!scheduler) return null;
    const now = new Date();
    return buildQueue({
      cards,
      logs: logs.map((log) => ({
        studyDay: log.studyDay,
        cardKey: log.cardKey,
        wasNew: log.wasNew,
        itemType: log.itemType,
      })),
      settings: {
        newPerDay: settings.newPerDay,
        reviewPerDay: settings.reviewPerDay,
        enabledDirections: settings.enabledDirections,
        lessonMin: settings.lessonMin,
        lessonMax: settings.lessonMax,
        countersEnabled: settings.countersEnabled,
        counterNewPerDay: settings.counterNewPerDay,
      },
      words: dataset.words,
      counters: dataset.counters,
      now,
      seed: `preview-${getStudyDay(now)}`,
    });
  }, [cards, logs, scheduler, settings, dataset]);

  const start = useCallback(async () => {
    if (!scheduler || !queuePreview) return [];
    const now = new Date();
    const due: SessionItem[] = queuePreview.due.slice(0, SESSION_SIZE).map((card) => ({
      itemType: card.itemType,
      itemId: card.itemId,
      direction: card.direction,
      card,
    }));
    const fresh: NewQueueItem[] = queuePreview.new.slice(0, Math.max(0, SESSION_SIZE - due.length));
    const materialized: SessionItem[] = [];
    for (const item of fresh) {
      const card = await ensureCard(item.itemType, item.itemId, item.direction, now);
      materialized.push({ ...item, card });
    }
    counters.current = { again: 0, hard: 0, good: 0, easy: 0, newLearned: 0 };
    dueBuckets.current = new Map();
    history.current = [];
    historyCounters.current = [];
    requeues.current = new Map();
    setItems([...due, ...materialized]);
    setIndex(0);
    setSummary(null);
    setCanUndo(false);
    await refresh();
    return [...due, ...materialized];
  }, [queuePreview, refresh, scheduler]);

  const current = items && index < items.length ? items[index]! : null;

  const grade = useCallback(
    async (value: GradeValue) => {
      if (!scheduler || !items || !current) return;
      const now = new Date();
      const before = current.card.state;
      history.current.push({ items, index });
      historyCounters.current.push({ ...counters.current });
      const result = await gradeCard({ card: current.card, grade: value, now, scheduler });
      if (value === 1) counters.current.again += 1;
      if (value === 2) counters.current.hard += 1;
      if (value === 3) counters.current.good += 1;
      if (value === 4) counters.current.easy += 1;
      if (before === 'new') counters.current.newLearned += 1;

      const diff = result.card.dueAt - now.getTime();
      const bucket = diff <= 0 ? '現在' : diff < 3_600_000 ? '1 小時內' : diff < 86_400_000 ? '1 天內' : '1 天以上';
      dueBuckets.current.set(bucket, (dueBuckets.current.get(bucket) ?? 0) + 1);

      const next = [...items];
      const requeueCount = requeues.current.get(current.card.key) ?? 0;
      if (diff > 0 && diff <= REQUEUE_WITHIN_MS && requeueCount < MAX_REQUEUE_PER_CARD) {
        requeues.current.set(current.card.key, requeueCount + 1);
        next.push({ ...current, card: result.card });
      }
      setItems(next);
      setIndex((previous) => previous + 1);
      setCanUndo(true);
      await refresh();
    },
    [current, items, refresh, scheduler],
  );

  const undo = useCallback(async () => {
    const snapshot = history.current.pop();
    const countersSnapshot = historyCounters.current.pop();
    if (!snapshot) return;
    await undoLastReview();
    setItems(snapshot.items);
    setIndex(snapshot.index);
    if (countersSnapshot) counters.current = countersSnapshot;
    setCanUndo(history.current.length > 0);
    await refresh();
  }, [refresh]);

  const finish = useCallback(async () => {
    const total = index;
    const c = counters.current;
    setSummary({
      reviewed: total,
      again: c.again,
      hard: c.hard,
      good: c.good,
      easy: c.easy,
      newLearned: c.newLearned,
      total,
      accuracy: total === 0 ? 0 : Math.round(((c.good + c.easy) / total) * 100),
      nextDueDistribution: [...dueBuckets.current.entries()].map(([label, count]) => ({ label, count })),
    });
    await updateMeta({ sessionCount: meta.sessionCount + 1, lastStudyDay: getStudyDay(new Date()) });
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      try {
        await navigator.storage.persist();
      } catch {
        /* 不影響流程 */
      }
    }
  }, [index, meta.sessionCount, updateMeta]);

  const reset = useCallback(() => {
    setItems(null);
    setIndex(0);
    setSummary(null);
    setCanUndo(false);
    history.current = [];
    historyCounters.current = [];
    requeues.current = new Map();
    counters.current = { again: 0, hard: 0, good: 0, easy: 0, newLearned: 0 };
    dueBuckets.current = new Map();
  }, []);

  return {
    items,
    index,
    current,
    total: items?.length ?? 0,
    summary,
    canUndo,
    queuePreview,
    start,
    grade,
    undo,
    finish,
    reset,
  };
}
