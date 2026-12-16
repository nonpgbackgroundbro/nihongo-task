import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useStore } from '../../app/store';
import { Badge, Button, Card, EmptyState, cx } from '../../ui/primitives';
import { useSpeech, speechTextForReading } from '../speech';
import type { CounterItem } from '../../domain/types';
import { SpeakerIcon } from '../../ui/icons';

export function CounterPage() {
  const { dataset, settings, updateSettings } = useStore();
  const speech = useSpeech();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [cat, setCat] = useState<string>(params.get('cat') ?? dataset.counterCategories[0] ?? '');
  const [tab, setTab] = useState<'table' | 'quiz'>('table');

  const items = useMemo(
    () => dataset.counters.filter((item) => item.cat === cat),
    [dataset.counters, cat],
  );

  const start = (mode: string) => {
    const search = new URLSearchParams({ mode, count: '10', scope: 'counterCat', value: cat });
    navigate(`/practice/session?${search.toString()}`);
  };

  return (
    <div className="flex flex-col gap-3">
      <div role="tablist" aria-label="量詞分頁" className="flex gap-2">
        {(['table', 'quiz'] as const).map((key) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            className={cx(
              'min-h-11 flex-1 rounded-xl text-sm font-semibold',
              tab === key ? 'bg-primary text-[var(--color-on-primary)]' : 'bg-surface-2 text-ink',
            )}
            onClick={() => setTab(key)}
          >
            {key === 'table' ? '速查表' : '測驗'}
          </button>
        ))}
      </div>

      <Card className="flex flex-col gap-2">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-semibold">類別（共 {dataset.counterCategories.length} 類）</span>
          <select
            className="min-h-11 rounded-xl border border-line bg-surface px-2"
            value={cat}
            onChange={(event) => setCat(event.target.value)}
          >
            {dataset.counterCategories.map((entry) => (
              <option key={entry} value={entry}>
                {entry}（{dataset.counters.filter((item) => item.cat === entry).length}）
              </option>
            ))}
          </select>
        </label>
        <p className="text-xs text-ink-soft">
          有色標記為易錯讀音（促音、濁音、半濁音或特殊讀法）。
        </p>
      </Card>

      {tab === 'table' ? (
        items.length === 0 ? (
          <EmptyState title="這個類別沒有資料" />
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {items.map((item) => (
              <CounterCell key={item.id} item={item} onSpeak={speech.available ? () => speech.speak(speechTextForReading(item.reading)) : undefined} />
            ))}
          </div>
        )
      ) : (
        <Card className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold">選擇題型</h2>
          <Button block onClick={() => start('counter-read')}>
            看寫法選讀音
          </Button>
          <Button block variant="secondary" onClick={() => start('counter-form')}>
            看讀音選寫法
          </Button>
          <Button
            block
            variant="secondary"
            disabled={!speech.available}
            onClick={() => start('counter-listen-num')}
          >
            聽音選數字{speech.available ? '' : '（需要日文語音）'}
          </Button>
          <label className="flex items-center gap-3 text-sm">
            <input
              type="checkbox"
              className="size-5"
              checked={settings.countersEnabled}
              onChange={(event) => void updateSettings({ countersEnabled: event.target.checked })}
            />
            把量詞加入每日複習（每日上限 {settings.counterNewPerDay} 張）
          </label>
        </Card>
      )}
    </div>
  );
}

function CounterCell({ item, onSpeak }: { item: CounterItem; onSpeak?: () => void }) {
  const label = `${item.num}${item.counter}`.trim();
  return (
    <div
      className={cx(
        'flex flex-col gap-1 rounded-[var(--radius-card)] border px-3 py-3',
        item.irregular ? 'border-accent bg-accent-soft' : 'border-line bg-surface',
      )}
    >
      <div className="flex items-center justify-between gap-1">
        <span className="jp text-lg font-bold">{label}</span>
        {item.irregular ? <Badge tone="accent">易錯</Badge> : null}
      </div>
      <span className="jp text-sm text-ink-soft">{item.reading}</span>
      <div className="flex items-center justify-between gap-1">
        <span className="text-xs text-ink-soft">{item.meaning}</span>
        {onSpeak ? (
          <button
            type="button"
            aria-label={`朗讀 ${label}`}
            className="inline-flex min-h-11 min-w-11 items-center justify-center text-ink"
            onClick={onSpeak}
          >
            <SpeakerIcon size={20} />
          </button>
        ) : null}
      </div>
    </div>
  );
}
