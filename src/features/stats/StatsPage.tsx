import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../../app/store';
import { Badge, Card, EmptyState } from '../../ui/primitives';
import { addStudyDays, getStudyDay, studyDayRange } from '../../domain/studyDay';
import { computeStreak } from '../../domain/streak';
import { FlameIcon } from '../../ui/icons';
import {
  accuracyByPos,
  activeDays,
  dailyActivity,
  leechWords,
  masteryTotals,
  overallAccuracy,
  weakestItems,
  wordMastery,
} from '../../domain/stats';
import { lessonMastery } from '../../domain/mastery';
import { ErrorBarChart, HeatCalendar, LineChart, StackedLessonBars } from './charts';

export function StatsPage() {
  const { dataset, settings, cards, cardsByItem, logs, attempts } = useStore();

  const today = getStudyDay(new Date());
  const last30 = useMemo(() => studyDayRange(addStudyDays(today, -29), today), [today]);
  const mastery = useMemo(
    () => wordMastery(dataset.words, cardsByItem, settings.enabledDirections),
    [dataset.words, cardsByItem, settings.enabledDirections],
  );
  const lessons = useMemo(() => lessonMastery(dataset.words, cardsByItem, settings.enabledDirections), [dataset.words, cardsByItem, settings.enabledDirections]);
  const activity = useMemo(() => dailyActivity(logs, attempts, last30), [logs, attempts, last30]);
  const streak = useMemo(() => computeStreak(activeDays(logs, attempts), today), [logs, attempts, today]);
  const leeches = useMemo(() => leechWords(dataset.words, cardsByItem), [dataset.words, cardsByItem]);
  const weakest = useMemo(() => weakestItems(attempts, 20), [attempts]);
  const posAccuracy = useMemo(() => accuracyByPos(attempts, dataset.words), [attempts, dataset.words]);
  const totals = useMemo(() => masteryTotals(mastery), [mastery]);
  const accuracy = overallAccuracy(attempts);

  const calendarDays = useMemo(() => studyDayRange(addStudyDays(today, -62), today), [today]);
  const activeSet = useMemo(() => activeDays(logs, attempts), [logs, attempts]);

  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold">總覽</h2>
        <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <Stat label="單字總數" value={dataset.words.length} />
          <Stat label="已熟悉" value={totals.familiar} />
          <Stat label="學習中" value={totals.learning} />
          <Stat label="未學" value={totals.new} />
          <Stat label="練習正確率" value={`${accuracy}%`} />
          <Stat label="目前連續" value={`${streak.current} 天`} />
          <Stat label="最長連續" value={`${streak.longest} 天`} />
          <Stat label="頑固字" value={leeches.length} />
        </div>
        <p className="text-xs text-ink-soft">
          熟悉＝所有啟用方向的卡片穩定度 ≥ 21 天且不在學習狀態。以今日學習日 {today} 計算。
        </p>
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold">熟練度地圖（18 課）</h2>
        <StackedLessonBars rows={lessons} />
        <p className="text-xs text-ink-soft">
          點長條可跳到單字庫該課；下方另提供文字摘要供螢幕閱讀器讀取。
        </p>
        <ul className="flex flex-col gap-1 text-xs text-ink-soft">
          {lessons.map((row) => (
            <li key={row.lesson}>
              <Link to={`/library?lesson=${row.lesson}`} className="underline">
                第 {row.lesson} 課
              </Link>
              ：共 {row.total}，未學 {row.new}、學習中 {row.learning}、熟悉 {row.familiar}（{row.familiarPercent}%）
            </li>
          ))}
        </ul>
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold">近 30 天學習量</h2>
        <HeatCalendar days={calendarDays} active={activeSet} protectedDays={streak.protectedDays} />
        <LineChart
          points={activity.map((row) => ({ label: row.day.slice(5), value: row.total }))}
          ariaLabel="近 30 天每日學習量"
          unit="項"
        />
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold">正確率趨勢（近 30 天）</h2>
        <LineChart
          points={activity.map((row) => ({ label: row.day.slice(5), value: row.accuracy }))}
          ariaLabel="近 30 天練習正確率"
          unit="%"
          maxValue={100}
        />
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold">各詞性正確率（作答 ≥3 次）</h2>
        {posAccuracy.length === 0 ? (
          <EmptyState title="還沒有足夠的練習紀錄" description="做幾輪練習後就會顯示各詞性的表現。" />
        ) : (
          <ErrorBarChart
            rows={posAccuracy.map((row) => ({ label: row.pos, value: row.accuracy, count: row.total }))}
            ariaLabel="各詞性正確率"
            unit="%"
          />
        )}
      </Card>

      <Card className="flex flex-col gap-3" id="leech">
        <h2 className="text-sm font-semibold">頑固字（lapses ≥ 6）</h2>
        {leeches.length === 0 ? (
          <p className="text-sm text-ink-soft">目前沒有頑固字。繼續保持！</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {leeches.map((row) => (
              <li key={row.word.id} className="flex items-center justify-between gap-2 text-sm">
                <Link to={`/library/${row.word.id}`} className="font-semibold text-primary">
                  {row.word.jp}
                </Link>
                <span className="text-ink-soft">{row.word.zh}</span>
                <Badge tone="danger">忘記 {row.lapses} 次</Badge>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold">最弱的 20 個單字</h2>
        {weakest.length === 0 ? (
          <p className="text-sm text-ink-soft">還沒有答錯紀錄。</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {weakest.map((row) => {
              const word = row.itemType === 'word' ? dataset.wordsById.get(row.itemId) : undefined;
              const counter = row.itemType === 'counter' ? dataset.countersById.get(row.itemId) : undefined;
              return (
                <li key={`${row.itemType}:${row.itemId}`} className="flex items-center justify-between gap-2 text-sm">
                  {word ? (
                    <Link to={`/library/${word.id}`} className="font-semibold text-primary">
                      {word.jp}
                    </Link>
                  ) : (
                    <Link to={`/counters?cat=${encodeURIComponent(counter?.cat ?? '')}`} className="font-semibold text-primary">
                      {counter?.num}
                      {counter?.counter}（{counter?.reading}）
                    </Link>
                  )}
                  <span className="text-ink-soft">
                    錯 {row.wrong} / {row.total}（{Math.round(row.errRate * 100)}%）
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold">連續天數與補救</h2>
        <p className="text-sm">
          目前{' '}
          <span className="inline-flex items-center gap-1 align-middle font-bold">
            <FlameIcon size={16} className="text-warning" />
            {streak.current}
          </span>{' '}
          天・最長 {streak.longest} 天
        </p>
        <p className="text-sm">補救餘額 {streak.protections} 次（累計獲得 {streak.earnedProtections} 次）</p>
        {streak.protectedDays.length > 0 ? (
          <p className="text-xs text-ink-soft">已自動補救：{streak.protectedDays.slice(-7).join('、')}</p>
        ) : null}
        <p className="text-xs text-ink-soft">
          有效學習日＝當天 SRS 評分數＋練習作答數 ≥ 5。每連續 7 個有效日獲得 1 次補救，最多持有 2 次。
        </p>
        {streak.broken && streak.lastBreakDay ? (
          <p className="text-xs text-ink-soft">
            最近一次中斷：{streak.lastBreakDay}。沒關係，今天重新開始就好。
          </p>
        ) : null}
      </Card>

      <p className="pb-2 text-center text-xs text-ink-soft">
        共 {cards.length} 張卡片・{logs.length} 筆複習紀錄・{attempts.length} 筆練習作答
      </p>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-xl bg-surface-2 px-3 py-2">
      <div className="text-xs text-ink-soft">{label}</div>
      <div className="text-lg font-bold">{value}</div>
    </div>
  );
}
