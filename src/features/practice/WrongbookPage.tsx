import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useStore } from '../../app/store';
import { Badge, Button, Card, EmptyState } from '../../ui/primitives';
import { getWrongbook } from '../../db/repository';
import { ERROR_TYPE_LABEL } from '../home/homeStats';
import type { ErrorType } from '../../domain/types';
import { RubyText } from '../../ui/RubyText';

const FILTERS: { key: 'all' | ErrorType; label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'meaning', label: '字義' },
  { key: 'reading', label: '讀音' },
  { key: 'listening', label: '聽力' },
  { key: 'counter', label: '量詞' },
];

export function WrongbookPage() {
  const { dataset, wrongbook, settings, refresh } = useStore();
  const navigate = useNavigate();
  const [filter, setFilter] = useState<'all' | ErrorType>('all');
  const [showResolved, setShowResolved] = useState(false);

  const rows = useMemo(
    () =>
      wrongbook.filter((row) => {
        if (!showResolved && row.resolvedAt !== null) return false;
        if (filter !== 'all' && row.errorType !== filter) return false;
        return true;
      }),
    [wrongbook, filter, showResolved],
  );

  const start = () => {
    const search = new URLSearchParams({ mode: 'jp2zh', count: '10', scope: 'wrongbook' });
    navigate(`/practice/session?${search.toString()}`);
  };

  const startCounter = () => {
    const search = new URLSearchParams({ mode: 'counter-read', count: '10', scope: 'counterCat' });
    navigate(`/practice/session?${search.toString()}`);
  };

  return (
    <div className="flex flex-col gap-3">
      <Card className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          {FILTERS.map((entry) => (
            <button
              key={entry.key}
              type="button"
              aria-pressed={filter === entry.key}
              onClick={() => setFilter(entry.key)}
              className={`min-h-11 rounded-xl border px-3 text-sm font-semibold ${
                filter === entry.key ? 'border-primary bg-primary-soft text-primary-ink' : 'border-line bg-surface'
              }`}
            >
              {entry.label}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-5" checked={showResolved} onChange={(event) => setShowResolved(event.target.checked)} />
          顯示已解決（歷史保留）
        </label>
        <div className="flex flex-wrap gap-2">
          <Button onClick={start} disabled={rows.length === 0}>
            練習錯題
          </Button>
          <Button variant="secondary" onClick={startCounter}>
            練量詞題
          </Button>
          <Button
            variant="ghost"
            onClick={async () => {
              const all = await getWrongbook({ includeResolved: true });
              void all;
              await refresh();
            }}
          >
            重新整理
          </Button>
        </div>
      </Card>

      {rows.length === 0 ? (
        <EmptyState
          title="錯題本是空的"
          description="練習答錯的項目會自動出現在這裡，連續答對 3 次就會移出。"
          action={<Button onClick={() => navigate('/practice')}>去練習</Button>}
        />
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((row) => {
            const word = row.itemType === 'word' ? dataset.wordsById.get(row.itemId) : undefined;
            const counter = row.itemType === 'counter' ? dataset.countersById.get(row.itemId) : undefined;
            const resolved = row.resolvedAt !== null;
            return (
              <li key={row.itemKey}>
                <Card className="flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-base font-semibold">
                        {word ? (
                          <RubyText jp={word.jp} reading={word.reading} show={settings.showReading} />
                        ) : (
                          `${counter?.num ?? ''}${counter?.counter ?? ''}`
                        )}
                      </span>
                      {resolved ? <Badge tone="success">已解決</Badge> : null}
                    </div>
                    <p className="truncate text-sm text-ink-soft">
                      {word ? word.zh : counter?.reading}・{ERROR_TYPE_LABEL[row.errorType]}
                    </p>
                    <p className="text-xs text-ink-soft">
                      答錯 {row.wrongCount} 次・連續答對 {row.streakCorrect}/3
                    </p>
                  </div>
                  {word ? (
                    <Link to={`/library/${word.id}`} className="min-h-11 rounded-xl px-3 py-2 text-sm font-semibold text-primary">
                      詳情
                    </Link>
                  ) : null}
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
