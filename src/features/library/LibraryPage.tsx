import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import * as wanakana from 'wanakana';
import { useStore } from '../../app/store';
import { Badge, Button, Card, EmptyState, cx } from '../../ui/primitives';
import { DeckPickerDialog } from './DeckPickerDialog';
import type { Word } from '../../domain/types';
import { classifyMastery, type Mastery } from '../../domain/mastery';
import { POS_VALUES } from '../../domain/types';
import { RubyText } from '../../ui/RubyText';
import { ArrowRightIcon, FlameIcon, StarIcon } from '../../ui/icons';

export type MasteryFilter = 'all' | Mastery | 'leech';

export interface LibraryFilters {
  query: string;
  lesson: number | 'all';
  pos: string | 'all';
  starred: boolean;
  mastery: MasteryFilter;
  hasExample: 'all' | 'yes' | 'no';
}

export const DEFAULT_FILTERS: LibraryFilters = {
  query: '',
  lesson: 'all',
  pos: 'all',
  starred: false,
  mastery: 'all',
  hasExample: 'all',
};

function expandQuery(query: string): string[] {
  const trimmed = query.trim();
  if (!trimmed) return [];
  const out = new Set<string>([trimmed]);
  if (/^[a-z\s'-]+$/i.test(trimmed)) {
    out.add(wanakana.toHiragana(trimmed.replace(/\s+/g, '')));
    out.add(wanakana.toKatakana(trimmed.replace(/\s+/g, '')));
  }
  return [...out].filter(Boolean);
}

export function filterWords(
  words: Word[],
  filters: LibraryFilters,
  options: {
    cardsByItem: Map<string, { direction: string; state: string; stability: number; reps: number; lapses: number }[]>;
    directions: string[];
    stars: Set<string>;
  },
): Word[] {
  const queries = expandQuery(filters.query).map((value) => value.normalize('NFKC').toLowerCase());
  return words.filter((word) => {
    if (filters.lesson !== 'all' && word.lesson !== filters.lesson) return false;
    if (filters.pos !== 'all' && !word.pos.includes(filters.pos as Word['pos'][number])) return false;
    if (filters.starred && !options.stars.has(`word:${word.id}`)) return false;
    if (filters.hasExample === 'yes' && !word.hasExample) return false;
    if (filters.hasExample === 'no' && word.hasExample) return false;
    const cards = options.cardsByItem.get(word.id) ?? [];
    if (filters.mastery !== 'all') {
      if (filters.mastery === 'leech') {
        if (!cards.some((card) => card.lapses >= 6)) return false;
      } else if (classifyMastery(cards as never, options.directions as never) !== filters.mastery) {
        return false;
      }
    }
    if (queries.length > 0) {
      const haystack = [word.jp, word.reading, word.zh].map((value) => value.normalize('NFKC').toLowerCase());
      const hit = queries.some((query) => haystack.some((value) => value.includes(query)));
      if (!hit) return false;
    }
    return true;
  });
}

export function LibraryPage() {
  const { dataset, cardsByItem, stars, settings } = useStore();
  const [searchParams] = useSearchParams();
  const [filters, setFilters] = useState<LibraryFilters>(() => {
    const lesson = searchParams.get('lesson');
    return lesson ? { ...DEFAULT_FILTERS, lesson: Number(lesson) } : DEFAULT_FILTERS;
  });
  const [visible, setVisible] = useState(60);
  const [tab, setTab] = useState<'words' | 'counters'>('words');
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [deckOpen, setDeckOpen] = useState(false);

  const results = useMemo(
    () =>
      filterWords(dataset.words, filters, {
        cardsByItem,
        directions: settings.enabledDirections,
        stars,
      }),
    [dataset.words, filters, cardsByItem, settings.enabledDirections, stars],
  );

  const shown = results.slice(0, visible);

  return (
    <div className="flex flex-col gap-3">
      <div role="tablist" aria-label="單字庫分頁" className="flex gap-2">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'words'}
          className={cx(
            'min-h-11 flex-1 rounded-xl text-sm font-semibold',
            tab === 'words' ? 'bg-primary text-[var(--color-on-primary)]' : 'bg-surface-2 text-ink',
          )}
          onClick={() => setTab('words')}
        >
          單字（{dataset.words.length}）
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'counters'}
          className={cx(
            'min-h-11 flex-1 rounded-xl text-sm font-semibold',
            tab === 'counters' ? 'bg-primary text-[var(--color-on-primary)]' : 'bg-surface-2 text-ink',
          )}
          onClick={() => setTab('counters')}
        >
          量詞（{dataset.counters.length}）
        </button>
      </div>

      {tab === 'counters' ? (
        <Link to="/counters" className="rounded-[var(--radius-card)] border border-line bg-surface p-4 text-sm">
          量詞速查表與測驗（16 類）
          <span className="ml-2 inline-flex items-center gap-1 font-semibold text-primary">
            前往
            <ArrowRightIcon size={16} />
          </span>
        </Link>
      ) : (
        <>
          <Card className="flex flex-col gap-3">
            <label className="flex flex-col gap-1 text-sm">
              <span className="sr-only">搜尋單字</span>
              <input
                type="search"
                className="min-h-11 rounded-xl border border-line bg-surface px-3"
                placeholder="搜尋漢字、假名、羅馬字或中文"
                value={filters.query}
                onChange={(event) => {
                  setFilters((previous) => ({ ...previous, query: event.target.value }));
                  setVisible(60);
                }}
                autoCapitalize="off"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                aria-label="搜尋單字"
              />
            </label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <label className="flex flex-col gap-1 text-xs">
                <span className="font-semibold">課數</span>
                <select
                  className="min-h-11 rounded-xl border border-line bg-surface px-2 text-sm"
                  value={String(filters.lesson)}
                  onChange={(event) =>
                    setFilters((previous) => ({
                      ...previous,
                      lesson: event.target.value === 'all' ? 'all' : Number(event.target.value),
                    }))
                  }
                >
                  <option value="all">全部</option>
                  {Array.from({ length: 18 }, (_, i) => i + 1).map((lesson) => (
                    <option key={lesson} value={lesson}>
                      第 {lesson} 課
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-xs">
                <span className="font-semibold">詞性</span>
                <select
                  className="min-h-11 rounded-xl border border-line bg-surface px-2 text-sm"
                  value={filters.pos}
                  onChange={(event) => setFilters((previous) => ({ ...previous, pos: event.target.value }))}
                >
                  <option value="all">全部</option>
                  {POS_VALUES.map((pos) => (
                    <option key={pos} value={pos}>
                      {pos}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-xs">
                <span className="font-semibold">掌握度</span>
                <select
                  className="min-h-11 rounded-xl border border-line bg-surface px-2 text-sm"
                  value={filters.mastery}
                  onChange={(event) =>
                    setFilters((previous) => ({ ...previous, mastery: event.target.value as MasteryFilter }))
                  }
                >
                  <option value="all">全部</option>
                  <option value="new">未學</option>
                  <option value="learning">學習中</option>
                  <option value="familiar">熟悉</option>
                  <option value="leech">頑固字</option>
                </select>
              </label>
              <label className="flex flex-col gap-1 text-xs">
                <span className="font-semibold">例句</span>
                <select
                  className="min-h-11 rounded-xl border border-line bg-surface px-2 text-sm"
                  value={filters.hasExample}
                  onChange={(event) =>
                    setFilters((previous) => ({ ...previous, hasExample: event.target.value as LibraryFilters['hasExample'] }))
                  }
                >
                  <option value="all">全部</option>
                  <option value="yes">有例句</option>
                  <option value="no">無例句</option>
                </select>
              </label>
              <label className="flex items-center gap-2 self-end text-sm">
                <input
                  type="checkbox"
                  className="size-5"
                  checked={filters.starred}
                  onChange={(event) => setFilters((previous) => ({ ...previous, starred: event.target.checked }))}
                />
                只看收藏
              </label>
              <Button
                variant="secondary"
                className="self-end"
                onClick={() => {
                  setFilters(DEFAULT_FILTERS);
                  setVisible(60);
                }}
              >
                清除篩選
              </Button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-ink-soft" aria-live="polite">
                共 {results.length} 筆符合
              </p>
              <Button
                variant={selectMode ? 'primary' : 'secondary'}
                onClick={() => {
                  setSelectMode((value) => !value);
                  setSelected([]);
                }}
              >
                {selectMode ? '結束選取' : '多選加入牌組'}
              </Button>
            </div>
          </Card>

          {results.length === 0 ? (
            <EmptyState title="沒有符合的單字" description="試著放寬篩選條件或清除搜尋字串。" />
          ) : (
            <>
              <ul className="flex flex-col gap-2">
                {shown.map((word) => (
                  <li key={word.id}>
                    {selectMode ? (
                      <label className="flex items-center gap-3 rounded-[var(--radius-card)] border border-line bg-surface px-3 py-3">
                        <input
                          type="checkbox"
                          className="size-5"
                          checked={selected.includes(word.id)}
                          onChange={(event) =>
                            setSelected((previous) =>
                              event.target.checked
                                ? [...previous, word.id]
                                : previous.filter((id) => id !== word.id),
                            )
                          }
                          aria-label={`選取 ${word.jp}`}
                        />
                        <span className="min-w-0 flex-1">
                          <WordRowContent word={word} />
                        </span>
                      </label>
                    ) : (
                      <WordRow word={word} />
                    )}
                  </li>
                ))}
              </ul>

              {selectMode ? (
                <div className="sticky bottom-20 z-20 flex flex-wrap items-center gap-2 rounded-xl border border-primary bg-primary-soft px-3 py-2 text-sm text-primary-ink">
                  <span className="font-semibold">已選 {selected.length} 筆</span>
                  <Button
                    onClick={() => setDeckOpen(true)}
                    disabled={selected.length === 0}
                  >
                    加入牌組
                  </Button>
                  <Button variant="ghost" onClick={() => setSelected([])} disabled={selected.length === 0}>
                    清除選取
                  </Button>
                </div>
              ) : null}
              {visible < results.length ? (
                <Button variant="secondary" block onClick={() => setVisible((value) => value + 80)}>
                  顯示更多（還有 {results.length - visible} 筆）
                </Button>
              ) : null}
              {selectMode ? <div className="h-16" aria-hidden /> : null}
            </>
          )}
        </>
      )}

      <DeckPickerDialog
        open={deckOpen}
        onClose={() => setDeckOpen(false)}
        itemKeys={selected.map((id) => `word:${id}`)}
      />
    </div>
  );
}

export function WordRow({ word }: { word: Word }) {
  return (
    <Link
      to={`/library/${word.id}`}
      className="flex items-center gap-3 rounded-[var(--radius-card)] border border-line bg-surface px-3 py-3"
    >
      <WordRowContent word={word} />
    </Link>
  );
}

export function WordRowContent({ word }: { word: Word }) {
  const { cardsByItem, settings, stars } = useStore();
  const cards = cardsByItem.get(word.id) ?? [];
  const mastery = classifyMastery(cards, settings.enabledDirections);
  const leech = cards.some((card) => card.lapses >= 6);
  const masteryLabel: Record<Mastery, { text: string; tone: 'neutral' | 'primary' | 'success' }> = {
    new: { text: '未學', tone: 'neutral' },
    learning: { text: '學習中', tone: 'primary' },
    familiar: { text: '熟悉', tone: 'success' },
  };
  return (
    <span className="flex items-center gap-3">
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-center gap-2">
          <span className="text-base font-semibold">
            <RubyText jp={word.jp} reading={word.reading} show={settings.showReading} />
          </span>
          {stars.has(`word:${word.id}`) ? (
            <span role="img" aria-label="已收藏" className="text-warning">
              <StarIcon size={15} filled />
            </span>
          ) : null}
          {leech ? (
            <span role="img" aria-label="頑固字" className="text-warning">
              <FlameIcon size={15} />
            </span>
          ) : null}
        </span>
        <span className="truncate text-sm text-ink-soft">
          第 {word.lesson} 課・{word.zh}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        <Badge tone={masteryLabel[mastery].tone}>{masteryLabel[mastery].text}</Badge>
        <span className="text-xs text-ink-soft">{word.pos[0]}</span>
      </span>
    </span>
  );
}
