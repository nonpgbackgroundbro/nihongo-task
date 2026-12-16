import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useStore } from '../../app/store';
import { Badge, Button, Card, EmptyState, ProgressBar, ProgressRing } from '../../ui/primitives';
import { getStudyDay, addStudyDays, studyDayRange } from '../../domain/studyDay';
import { activeDays, dailyActivity, highestLeechCount } from './homeStats';
import { computeStreak } from '../../domain/streak';
import { EXPORT_REMINDER_DAYS, EXPORT_REMINDER_REVIEWS } from '../../domain/constants';
import { useStudySession } from '../study/useStudySession';
import { Onboarding } from './Onboarding';
import { cardKey } from '../../domain/card';
import { Alert } from '../../ui/primitives';
import { CheckCircleIcon, FlameIcon, ShieldIcon } from '../../ui/icons';

/** 「再學 N 個新字」每次手動加學的數量。 */
const EXTRA_NEW_BATCH = 5;

export function HomePage() {
  const { dataset, settings, logs, attempts, cards, meta, updateSettings } = useStore();
  const navigate = useNavigate();
  const session = useStudySession();
  const [busy, setBusy] = useState(false);
  const [noMoreNew, setNoMoreNew] = useState(false);

  const today = getStudyDay(new Date());
  const queue = session.queuePreview;

  const stats = useMemo(() => {
    const active = activeDays(logs, attempts);
    const streak = computeStreak(active, today);
    const last7 = studyDayRange(addStudyDays(today, -6), today);
    const activity = dailyActivity(logs, attempts, last7);
    const todaysLogs = logs.filter((log) => log.studyDay === today).length;
    const todaysAnswers = attempts.filter((attempt) => attempt.studyDay === today).length;
    return { streak, activity, done: todaysLogs + todaysAnswers, leeches: highestLeechCount(cards) };
  }, [logs, attempts, cards, today]);

  const dueCount = queue?.due.length ?? 0;
  const newCount = queue?.new.length ?? 0;
  const planTotal = dueCount + newCount;
  const minutes = Math.max(1, Math.round((planTotal * 12) / 60));

  const goal = Math.max(1, settings.newPerDay + settings.reviewPerDay);
  const extraNewUsed = Math.max(0, (queue?.used.newWords ?? 0) - settings.newPerDay);
  const exportReminder = useMemo(() => {
    const reviews = logs.length;
    const lastExport = meta.lastExportAt;
    if (reviews < EXPORT_REMINDER_REVIEWS) return false;
    if (lastExport === null) return true;
    const daysSince = (Date.now() - lastExport) / 86_400_000;
    return daysSince > EXPORT_REMINDER_DAYS;
  }, [logs.length, meta.lastExportAt]);

  /** 課範圍內、尚未建立任何啟用方向卡片的單字數。 */
  const availableNew = useMemo(() => {
    const keys = new Set(cards.map((card) => card.key));
    return dataset.words.filter(
      (word) =>
        word.lesson >= settings.lessonMin &&
        word.lesson <= settings.lessonMax &&
        settings.enabledDirections.some((direction) => !keys.has(cardKey('word', word.id, direction))),
    ).length;
  }, [cards, dataset, settings]);

  const startReview = async () => {
    setBusy(true);
    const items = await session.start();
    setBusy(false);
    if (items.length === 0) return;
    navigate('/study');
  };

  const practiceRandom = () => navigate('/practice/session?mode=jp2zh&scope=all&count=10&from=home');
  const learnMore = async () => {
    setBusy(true);
    setNoMoreNew(false);
    const items = await session.start(EXTRA_NEW_BATCH);
    setBusy(false);
    if (items.length === 0) {
      setNoMoreNew(true);
      return;
    }
    navigate('/study');
  };

  if (!settings.onboardingDone) {
    return <Onboarding onDone={() => updateSettings({ onboardingDone: true })} onStart={startReview} />;
  }

  return (
    <div className="flex flex-col gap-4">
      <Card className="flex items-center gap-4">
        <ProgressRing value={Math.min(stats.done, goal)} max={goal} label={`今日進度 ${stats.done} 項`} />
        <div className="flex flex-1 flex-col gap-2">
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1 text-2xl font-bold">
              <FlameIcon size={24} className="text-warning" />
              {stats.streak.current}
            </span>
            <span className="text-sm text-ink-soft">天連續</span>
            {stats.streak.protections > 0 ? (
              <Badge tone="primary" className="ml-auto inline-flex items-center gap-1">
                <ShieldIcon size={14} />
                補救 {stats.streak.protections}
              </Badge>
            ) : null}
          </div>
          <p className="text-xs text-ink-soft">
            最長 {stats.streak.longest} 天
            {stats.streak.protectedDays.length > 0
              ? `・已自動補救 ${stats.streak.protectedDays.length} 天`
              : ''}
          </p>
          <p className="text-xs text-ink-soft">
            {stats.streak.current === 0
              ? '今天開始，明天就有一條新的連續紀錄。'
              : '有效學習日以當天完成 5 項以上計算。'}
          </p>
        </div>
      </Card>

      {planTotal > 0 ? (
        <Card className="flex flex-col gap-3">
          <Button variant="primary" size="lg" block onClick={startReview} disabled={busy}>
            {busy ? '準備中…' : '開始今日複習'}
          </Button>
          <p className="text-center text-sm text-ink-soft">
            複習 {dueCount} 張・新字 {newCount} 張・約 {minutes} 分鐘
          </p>
          {dueCount + newCount === 0 ? (
            <p className="text-center text-xs text-ink-soft">今日額度已用完，仍可繼續練習。</p>
          ) : null}
        </Card>
      ) : (
        <EmptyState
          title="今天完成了"
          icon={<CheckCircleIcon size={36} className="text-success" />}
          description="沒有到期的卡片。休息一下，或再學幾個新字。"
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button onClick={learnMore} disabled={busy || availableNew === 0}>
                {availableNew === 0
                  ? '範圍內已全部學過'
                  : `再學 ${Math.min(EXTRA_NEW_BATCH, availableNew)} 個新字`}
              </Button>
              <Button variant="secondary" onClick={practiceRandom}>
                隨機練習 10 題
              </Button>
            </div>
          }
        />
      )}

      {noMoreNew ? (
        <Alert tone="warning" title="沒有更多新字">
          課範圍內的新字都學過了。可到設定把範圍調大，或明天再回來。
        </Alert>
      ) : null}

      <div className="grid grid-cols-2 gap-3">
        <Card className="flex flex-col gap-1">
          <span className="text-xs text-ink-soft">頑固字</span>
          <span className="text-xl font-bold">{stats.leeches}</span>
          <Link to="/stats#leech" className="text-xs font-semibold text-primary">
            查看清單
          </Link>
        </Card>
        <Card className="flex flex-col gap-1">
          <span className="text-xs text-ink-soft">已到期</span>
          <span className="text-xl font-bold">{dueCount}</span>
          <span className="text-xs text-ink-soft">張卡片</span>
        </Card>
      </div>

      <Card className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">近 7 天</h2>
          <Link to="/stats" className="text-xs font-semibold text-primary">
            完整統計
          </Link>
        </div>
        <WeeklyBars activity={stats.activity} />
      </Card>

      {exportReminder ? (
        <Card className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-ink-soft">距離上次匯出已超過 {EXPORT_REMINDER_DAYS} 天，建議備份。</p>
          <Link to="/settings" className="min-h-11 rounded-xl bg-secondary px-3 py-2 text-sm font-semibold text-ink">
            前往匯出
          </Link>
        </Card>
      ) : null}

      <Card className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold">今日額度</h2>
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-xs text-ink-soft">
            <span>新字</span>
            <span>
              {queue?.used.newWords ?? 0} / {settings.newPerDay}
              {extraNewUsed > 0 ? `（手動加學 ${extraNewUsed}）` : ''}
            </span>
          </div>
          <ProgressBar
            value={Math.min(queue?.used.newWords ?? 0, settings.newPerDay)}
            max={Math.max(1, settings.newPerDay)}
            label="新字額度"
          />
        </div>
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-xs text-ink-soft">
            <span>複習</span>
            <span>
              {queue?.used.review ?? 0} / {settings.reviewPerDay}
            </span>
          </div>
          <ProgressBar value={queue?.used.review ?? 0} max={Math.max(1, settings.reviewPerDay)} label="複習額度" />
        </div>
        <p className="text-xs text-ink-soft">
          範圍：第 {settings.lessonMin}–{settings.lessonMax} 課・{dataset.words.length} 個單字
        </p>
      </Card>
    </div>
  );
}

function WeeklyBars({ activity }: { activity: { day: string; total: number }[] }) {
  const max = Math.max(1, ...activity.map((row) => row.total));
  const summary = activity.map((row) => `${row.day.slice(5)}：${row.total} 項`).join('、');
  return (
    <div>
      <div className="flex h-24 items-end gap-2" role="img" aria-label={`近 7 天學習量：${summary}`}>
        {activity.map((row) => (
          <div key={row.day} className="flex flex-1 flex-col items-center gap-1">
            <div
              className="w-full rounded-t-md bg-primary"
              style={{ height: `${Math.max(4, (row.total / max) * 72)}px`, opacity: row.total === 0 ? 0.25 : 1 }}
            />
            <span className="text-[10px] text-ink-soft">{row.day.slice(8)}</span>
          </div>
        ))}
      </div>
      <p className="mt-1 text-xs text-ink-soft">近 7 天共 {activity.reduce((sum, row) => sum + row.total, 0)} 項</p>
      <span className="sr-only">{summary}</span>
    </div>
  );
}
