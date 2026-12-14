import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { buildDataset, type Dataset } from '../domain/dataset';
import type { CounterItem, DataMeta, Word } from '../domain/types';
import type { CardState } from '../domain/card';
import type {
  AttemptRecord,
  DeckRecord,
  MetaValues,
  ReviewLogRecord,
  SettingsRecord,
  WrongbookRecord,
} from '../db/records';
import { db, getMeta, getSettings, saveSettings } from '../db/database';
import { getAttempts, getCards, getReviews, getStarKeys, listDecks } from '../db/repository';
import { createScheduler, type Scheduler } from '../domain/srs';
import { ensureDefaults } from '../db/database';

export interface StoreState {
  loading: boolean;
  error: string | null;
  dataset: Dataset;
  settings: SettingsRecord;
  meta: MetaValues;
  cards: CardState[];
  cardsByItem: Map<string, CardState[]>;
  logs: ReviewLogRecord[];
  attempts: AttemptRecord[];
  wrongbook: WrongbookRecord[];
  stars: Set<string>;
  decks: DeckRecord[];
  scheduler: Scheduler | null;
  now: () => Date;
}

export interface StoreActions {
  updateSettings: (patch: Partial<SettingsRecord>) => Promise<void>;
  updateMeta: (patch: Partial<MetaValues>) => Promise<void>;
  refresh: () => Promise<void>;
  reloadStatic: () => Promise<void>;
}

const StoreContext = createContext<(StoreState & StoreActions) | null>(null);

const BASE = import.meta.env.BASE_URL || '/';

async function fetchJson<T>(path: string): Promise<T> {
  const response = await fetch(`${BASE}data/${path}`);
  if (!response.ok) throw new Error(`載入 ${path} 失敗（${response.status}）`);
  return (await response.json()) as T;
}

function groupCards(cards: CardState[]): Map<string, CardState[]> {
  const map = new Map<string, CardState[]>();
  for (const card of cards) {
    const list = map.get(card.itemId) ?? [];
    list.push(card);
    map.set(card.itemId, list);
  }
  return map;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [words, setWords] = useState<Word[]>([]);
  const [counters, setCounters] = useState<CounterItem[]>([]);
  const [dataMeta, setDataMeta] = useState<DataMeta | null>(null);
  const [settings, setSettingsState] = useState<SettingsRecord | null>(null);
  const [meta, setMetaState] = useState<MetaValues | null>(null);
  const [cards, setCards] = useState<CardState[]>([]);
  const [logs, setLogs] = useState<ReviewLogRecord[]>([]);
  const [attempts, setAttempts] = useState<AttemptRecord[]>([]);
  const [wrongbook, setWrongbook] = useState<WrongbookRecord[]>([]);
  const [stars, setStars] = useState<Set<string>>(new Set());
  const [decks, setDecks] = useState<DeckRecord[]>([]);
  const [scheduler, setScheduler] = useState<Scheduler | null>(null);
  const staticLoaded = useRef(false);

  const reloadStatic = useCallback(async () => {
    const [wordsJson, countersJson, metaJson] = await Promise.all([
      fetchJson<Word[]>('words.json'),
      fetchJson<CounterItem[]>('counters.json'),
      fetchJson<DataMeta>('data-meta.json'),
    ]);
    setWords(wordsJson);
    setCounters(countersJson);
    setDataMeta(metaJson);
    staticLoaded.current = true;
  }, []);

  const refresh = useCallback(async () => {
    const [nextSettings, nextMeta, nextCards, nextLogs, nextAttempts, nextWrongbook, nextStars, nextDecks] =
      await Promise.all([
        getSettings(),
        getMeta(),
        getCards(),
        getReviews(),
        getAttempts(),
        db.wrongbook.toArray(),
        getStarKeys(),
        listDecks(),
      ]);
    setSettingsState(nextSettings);
    setMetaState(nextMeta);
    setCards(nextCards);
    setLogs(nextLogs);
    setAttempts(nextAttempts);
    setWrongbook(nextWrongbook);
    setStars(nextStars);
    setDecks(nextDecks);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await ensureDefaults();
        await reloadStatic();
        await refresh();
        const instance = await createScheduler();
        if (!cancelled) setScheduler(instance);
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : String(cause));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadStatic, refresh]);

  // 立即更新畫面（樂觀更新），再寫入資料庫，避免勾選框在非同步寫入完成前被覆蓋回舊值。
  const updateSettings = useCallback(async (patch: Partial<SettingsRecord>) => {
    setSettingsState((previous) => (previous ? { ...previous, ...patch, id: 1 } : previous));
    const next = await saveSettings(patch);
    setSettingsState(next);
  }, []);

  const updateMeta = useCallback(async (patch: Partial<MetaValues>) => {
    setMetaState((previous) => (previous ? { ...previous, ...patch } : previous));
    const next = await (await import('../db/database')).saveMeta(patch);
    setMetaState(next);
  }, []);

  const dataset = useMemo(() => buildDataset(words, counters, dataMeta), [words, counters, dataMeta]);
  const cardsByItem = useMemo(() => groupCards(cards), [cards]);
  const now = useCallback(() => new Date(), []);

  const value = useMemo<(StoreState & StoreActions) | null>(() => {
    if (loading || !settings || !meta) return null;
    return {
      loading,
      error,
      dataset,
      settings,
      meta,
      cards,
      cardsByItem,
      logs,
      attempts,
      wrongbook,
      stars,
      decks,
      scheduler,
      now,
      updateSettings,
      updateMeta,
      refresh,
      reloadStatic,
    };
  }, [
    loading, error, dataset, settings, meta, cards, cardsByItem, logs, attempts, wrongbook,
    stars, decks, scheduler, now, updateSettings, updateMeta, refresh, reloadStatic,
  ]);

  if (error) {
    return (
      <div className="mx-auto flex max-w-md flex-col gap-3 p-6" role="alert">
        <h1 className="text-lg font-semibold">載入失敗</h1>
        <p className="text-sm text-ink-soft">{error}</p>
        <p className="text-sm text-ink-soft">
          請確認網路可載入靜態資料檔，或稍後再試。單字資料不會離開你的裝置。
        </p>
        <button
          type="button"
          className="min-h-11 rounded-xl bg-primary px-4 text-sm font-semibold text-[var(--color-on-primary)]"
          onClick={() => window.location.reload()}
        >
          重新載入
        </button>
      </div>
    );
  }

  if (!value) {
    return (
      <div className="flex min-h-dvh items-center justify-center" aria-live="polite">
        <p className="text-sm text-ink-soft">載入中…</p>
      </div>
    );
  }

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const value = useContext(StoreContext);
  if (!value) throw new Error('useStore 必須在 StoreProvider 內使用');
  return value;
}
