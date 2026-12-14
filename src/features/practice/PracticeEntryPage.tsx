import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useStore } from '../../app/store';
import { Badge, Button, Card, EmptyState, cx } from '../../ui/primitives';
import { QUIZ_MODES, type QuizMode } from '../../domain/quiz';
import { LEECH_LAPSES } from '../../domain/constants';
import { useSpeech } from '../speech';

const COUNTS = [10, 20, 50, 'inf'] as const;

export function PracticeEntryPage() {
  const { dataset, settings, stars, wrongbook, decks, cards } = useStore();
  const speech = useSpeech();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [mode, setMode] = useState<QuizMode>((params.get('mode') as QuizMode) ?? 'jp2zh');
  const [scope, setScope] = useState('all');
  const [lesson, setLesson] = useState(1);
  const [rangeMin, setRangeMin] = useState(settings.lessonMin);
  const [rangeMax, setRangeMax] = useState(settings.lessonMax);
  const [deckId, setDeckId] = useState(decks[0]?.id ?? '');
  const [count, setCount] = useState<(typeof COUNTS)[number]>(10);

  const isCounterMode = mode.startsWith('counter');
  const leechCount = useMemo(() => {
    const byItem = new Map<string, number>();
    for (const card of cards) byItem.set(card.itemId, Math.max(byItem.get(card.itemId) ?? 0, card.lapses));
    return [...byItem.values()].filter((lapses) => lapses >= LEECH_LAPSES).length;
  }, [cards]);

  const availableModes = QUIZ_MODES.filter((entry) => {
    if (entry.mode === 'listen' || entry.mode === 'dictation') return speech.available;
    return true;
  });

  const start = () => {
    const search = new URLSearchParams();
    search.set('mode', mode);
    search.set('count', String(count));
    search.set('seed', `${mode}-${scope}-${Date.now()}`);
    if (isCounterMode) {
      if (scope.startsWith('counter:')) {
        search.set('scope', 'counterCat');
        search.set('value', scope.slice('counter:'.length));
      } else {
        search.set('scope', 'counterCat');
      }
    } else if (scope === 'lessons') {
      search.set('scope', 'lessons');
      search.set('lessonMin', String(rangeMin));
      search.set('lessonMax', String(rangeMax));
    } else if (scope === 'lesson') {
      search.set('scope', 'lesson');
      search.set('value', String(lesson));
    } else if (scope === 'deck') {
      search.set('scope', 'deck');
      search.set('value', deckId);
    } else {
      search.set('scope', scope);
    }
    navigate(`/practice/session?${search.toString()}`);
  };

  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold">1. 選擇模式</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {availableModes.map((entry) => (
            <button
              key={entry.mode}
              type="button"
              onClick={() => setMode(entry.mode)}
              aria-pressed={mode === entry.mode}
              className={cx(
                'flex min-h-16 flex-col items-start justify-center rounded-xl border px-3 py-2 text-left text-sm',
                mode === entry.mode ? 'border-primary bg-primary-soft text-primary-ink' : 'border-line bg-surface',
              )}
            >
              <span className="font-semibold">{entry.label}</span>
              <span className="text-xs text-ink-soft">{entry.description}</span>
            </button>
          ))}
        </div>
        {!speech.available ? (
          <p className="text-xs text-ink-soft">
            此裝置沒有可用的日文語音，聽音選字與聽寫已停用。可在設定頁查看說明。
          </p>
        ) : null}
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold">2. 選擇範圍</h2>
        {isCounterMode ? (
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold">量詞類別</span>
            <select
              className="min-h-11 rounded-xl border border-line bg-surface px-2"
              value={scope.startsWith('counter:') ? scope : 'counter:all'}
              onChange={(event) => setScope(event.target.value)}
            >
              <option value="counter:all">全部類別</option>
              {dataset.counterCategories.map((cat) => (
                <option key={cat} value={`counter:${cat}`}>
                  {cat}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <div className="flex flex-col gap-2">
            {[
              { key: 'all', label: `全部（第 ${settings.lessonMin}–${settings.lessonMax} 課）` },
              { key: 'lessons', label: `課範圍滑桿（目前 ${settings.lessonMin}–${settings.lessonMax}）` },
              { key: 'lesson', label: '單一課' },
              { key: 'favorites', label: `收藏（${[...stars].filter((k) => k.startsWith('word:')).length}）` },
              { key: 'wrongbook', label: `錯題本（${wrongbook.filter((row) => row.itemType === 'word').length}）` },
              { key: 'leech', label: `頑固字（${leechCount}）` },
              { key: 'deck', label: '自訂牌組' },
            ].map((option) => (
              <label key={option.key} className="flex min-h-11 items-center gap-3 text-sm">
                <input
                  type="radio"
                  name="scope"
                  className="size-5"
                  checked={scope === option.key}
                  onChange={() => setScope(option.key)}
                />
                {option.label}
              </label>
            ))}
            {scope === 'lessons' ? (
              <div className="flex flex-col gap-3 rounded-xl bg-surface-2 px-3 py-3">
                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-semibold">從第 {rangeMin} 課</span>
                  <input
                    type="range"
                    min={1}
                    max={18}
                    value={rangeMin}
                    onChange={(event) => {
                      const value = Number(event.target.value);
                      setRangeMin(value);
                      if (value > rangeMax) setRangeMax(value);
                    }}
                    aria-label="課範圍起始"
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-semibold">到第 {rangeMax} 課</span>
                  <input
                    type="range"
                    min={1}
                    max={18}
                    value={rangeMax}
                    onChange={(event) => {
                      const value = Number(event.target.value);
                      setRangeMax(value);
                      if (value < rangeMin) setRangeMin(value);
                    }}
                    aria-label="課範圍結束"
                  />
                </label>
              </div>
            ) : null}
            {scope === 'lesson' ? (
              <label className="flex items-center gap-2 text-sm">
                <span>第</span>
                <select
                  className="min-h-11 rounded-xl border border-line bg-surface px-2"
                  value={lesson}
                  onChange={(event) => setLesson(Number(event.target.value))}
                >
                  {Array.from({ length: 18 }, (_, i) => i + 1).map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
                <span>課</span>
              </label>
            ) : null}
            {scope === 'deck' ? (
              decks.length === 0 ? (
                <p className="text-sm text-ink-soft">
                  還沒有牌組，<Link to="/decks" className="font-semibold text-primary">前往建立</Link>。
                </p>
              ) : (
                <select
                  className="min-h-11 rounded-xl border border-line bg-surface px-2 text-sm"
                  value={deckId}
                  onChange={(event) => setDeckId(event.target.value)}
                >
                  {decks.map((deck) => (
                    <option key={deck.id} value={deck.id}>
                      {deck.name}（{deck.itemKeys.length}）
                    </option>
                  ))}
                </select>
              )
            ) : null}
          </div>
        )}
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold">3. 選擇題數</h2>
        <div className="flex flex-wrap gap-2">
          {COUNTS.map((value) => (
            <button
              key={String(value)}
              type="button"
              onClick={() => setCount(value)}
              aria-pressed={count === value}
              className={cx(
                'min-h-11 min-w-16 rounded-xl border px-3 text-sm font-semibold',
                count === value ? 'border-primary bg-primary-soft text-primary-ink' : 'border-line bg-surface',
              )}
            >
              {value === 'inf' ? '無限' : value}
            </button>
          ))}
        </div>
        {mode === 'zh2jp' ? (
          <p className="text-xs text-ink-soft">中→日：若同一個中文對應多個日文，選項任一個都算對，並會提示另一個說法。</p>
        ) : null}
      </Card>

      <Button size="lg" block onClick={start}>
        開始練習
      </Button>

      <div className="grid grid-cols-2 gap-3">
        <Link to="/wrongbook" className="rounded-[var(--radius-card)] border border-line bg-surface p-3 text-sm">
          <Badge tone="danger">錯題本</Badge>
          <p className="mt-1 text-ink-soft">{wrongbook.length} 項待複習</p>
        </Link>
        <Link to="/decks" className="rounded-[var(--radius-card)] border border-line bg-surface p-3 text-sm">
          <Badge tone="primary">自訂牌組</Badge>
          <p className="mt-1 text-ink-soft">{decks.length} 個牌組</p>
        </Link>
      </div>

      {dataset.counters.length === 0 ? <EmptyState title="量詞資料尚未載入" /> : null}
    </div>
  );
}
