import { useNavigate } from 'react-router-dom';
import type { LessonMasteryRow } from '../../domain/mastery';

/** 手寫 SVG 圖表；每個圖都附可讀文字替代。 */

export function StackedLessonBars({ rows }: { rows: LessonMasteryRow[] }) {
  const navigate = useNavigate();
  const max = Math.max(1, ...rows.map((row) => row.total));
  return (
    <ul className="flex flex-col gap-2">
      {rows.map((row) => (
        <li key={row.lesson} className="flex items-center gap-2">
          <span className="w-10 shrink-0 text-xs text-ink-soft">第 {row.lesson} 課</span>
          <button
            type="button"
            className="flex h-6 flex-1 overflow-hidden rounded-md border border-line"
            style={{ maxWidth: `${(row.total / max) * 100}%` }}
            onClick={() => navigate(`/library?lesson=${row.lesson}`)}
            aria-label={`第 ${row.lesson} 課：熟悉 ${row.familiar}、學習中 ${row.learning}、未學 ${row.new}，熟悉度 ${row.familiarPercent}%`}
          >
            <span
              className="h-full bg-success"
              style={{ width: `${row.total === 0 ? 0 : (row.familiar / row.total) * 100}%` }}
            />
            <span
              className="h-full bg-primary"
              style={{ width: `${row.total === 0 ? 0 : (row.learning / row.total) * 100}%` }}
            />
            <span
              className="h-full bg-surface-2"
              style={{ width: `${row.total === 0 ? 0 : (row.new / row.total) * 100}%` }}
            />
          </button>
          <span className="w-10 shrink-0 text-right text-xs font-semibold">{row.familiarPercent}%</span>
        </li>
      ))}
      <li className="flex flex-wrap gap-3 text-xs text-ink-soft">
        <span className="inline-flex items-center gap-1">
          <span className="inline-block size-3 rounded bg-success" />
          熟悉
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="inline-block size-3 rounded bg-primary" />
          學習中
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="inline-block size-3 rounded bg-surface-2" />
          未學
        </span>
      </li>
    </ul>
  );
}

export function LineChart({
  points,
  ariaLabel,
  unit,
  maxValue,
}: {
  points: { label: string; value: number }[];
  ariaLabel: string;
  unit: string;
  maxValue?: number;
}) {
  const width = 320;
  const height = 96;
  const max = maxValue ?? Math.max(1, ...points.map((point) => point.value));
  const step = points.length > 1 ? width / (points.length - 1) : width;
  const path = points
    .map((point, index) => `${index === 0 ? 'M' : 'L'}${(index * step).toFixed(1)},${(height - (point.value / max) * (height - 8)).toFixed(1)}`)
    .join(' ');
  const summary = points
    .filter((point) => point.value > 0)
    .map((point) => `${point.label} ${point.value}${unit}`)
    .join('、');

  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} className="h-28 w-full" role="img" aria-label={`${ariaLabel}。${summary || '尚無資料'}`}>
        <line x1="0" y1={height - 1} x2={width} y2={height - 1} stroke="var(--color-line)" strokeWidth="1" />
        <path d={path} fill="none" stroke="var(--color-primary)" strokeWidth="2" />
        {points.map((point, index) =>
          point.value > 0 ? (
            <circle
              key={point.label}
              cx={index * step}
              cy={height - (point.value / max) * (height - 8)}
              r="2.5"
              fill="var(--color-primary)"
            />
          ) : null,
        )}
      </svg>
      <p className="text-xs text-ink-soft">
        最高 {Math.max(0, ...points.map((point) => point.value))}
        {unit}・共 {points.length} 天
      </p>
    </div>
  );
}

export function ErrorBarChart({
  rows,
  ariaLabel,
  unit,
}: {
  rows: { label: string; value: number; count: number }[];
  ariaLabel: string;
  unit: string;
}) {
  const summary = rows.map((row) => `${row.label} ${row.value}${unit}（${row.count} 題）`).join('、');
  return (
    <div>
      <ul className="flex flex-col gap-2" role="img" aria-label={`${ariaLabel}：${summary}`}>
        {rows.map((row) => (
          <li key={row.label} className="flex items-center gap-2 text-xs">
            <span className="w-16 shrink-0 truncate">{row.label}</span>
            <span className="h-3 flex-1 overflow-hidden rounded-full bg-surface-2">
              <span
                className="block h-full rounded-full"
                style={{
                  width: `${row.value}%`,
                  background: row.value >= 80 ? 'var(--color-success)' : row.value >= 50 ? 'var(--color-warning)' : 'var(--color-danger)',
                }}
              />
            </span>
            <span className="w-14 shrink-0 text-right font-semibold">
              {row.value}%（{row.count}）
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function HeatCalendar({
  days,
  active,
  protectedDays,
}: {
  days: string[];
  active: Set<string>;
  protectedDays: string[];
}) {
  const protectedSet = new Set(protectedDays);
  return (
    <div>
      <div className="flex flex-wrap gap-1" role="img" aria-label={`連續天數日曆，共 ${days.length} 天，有效學習日 ${days.filter((day) => active.has(day)).length} 天`}>
        {days.map((day) => (
          <span
            key={day}
            title={day}
            className="size-3 rounded-sm"
            style={{
              background: active.has(day)
                ? 'var(--color-success)'
                : protectedSet.has(day)
                  ? 'var(--color-warning)'
                  : 'var(--color-surface-2)',
            }}
          />
        ))}
      </div>
      <p className="mt-1 text-xs text-ink-soft">
        綠＝有效學習日、黃＝補救日、灰＝未達成（近 {days.length} 天）
      </p>
    </div>
  );
}
