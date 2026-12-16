import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../../app/store';
import { Alert, Button, Card, EmptyState, IconButton, ProgressBar } from '../../ui/primitives';
import { useStudySession } from './useStudySession';
import { Flashcard } from './Flashcard';
import { DeckPickerDialog } from '../library/DeckPickerDialog';
import { addToWrongbook, toggleStar } from '../../db/repository';
import { SESSION_SIZE } from '../../domain/constants';
import { buildStudyQuestion, needsQuiz } from '../../domain/studyQuestion';
import { CheckCircleIcon, UndoIcon } from '../../ui/icons';

export function StudyPage() {
  const { dataset, settings, scheduler, stars, cardsByItem, wrongbook, refresh } = useStore();
  const session = useStudySession();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [deckTarget, setDeckTarget] = useState<string | null>(null);

  useEffect(() => {
    if (session.items === null) void session.start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finished = session.items !== null && session.index >= session.items.length;

  useEffect(() => {
    if (finished && session.summary === null) void session.finish();
  }, [finished, session]);

  const grade = async (value: 1 | 2 | 3 | 4, quizCorrect?: boolean | null) => {
    setBusy(true);
    await session.grade(value, quizCorrect ?? null);
    setBusy(false);
  };

  if (session.items === null) {
    return (
      <EmptyState
        title="沒有可複習的卡片"
        description="到設定調整課範圍或每日新字數，或先做幾題練習。"
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Button onClick={() => navigate('/settings')}>前往設定</Button>
            <Button variant="secondary" onClick={() => navigate('/practice')}>
              去練習
            </Button>
          </div>
        }
      />
    );
  }

  if (session.items.length === 0) {
    return (
      <EmptyState
        title="今天完成了"
        description="目前沒有到期卡片，也沒有可引入的新字。明天見！"
        action={<Button onClick={() => navigate('/')}>回首頁</Button>}
      />
    );
  }

  if (finished) {
    const summary = session.summary;
    return (
      <div className="flex flex-col gap-4">
        <Card className="nt-pop flex flex-col gap-3 text-center">
          <h2 className="flex items-center justify-center gap-2 text-lg font-bold">
            <CheckCircleIcon size={22} className="text-success" />
            這一輪完成
          </h2>
          {summary ? (
            <>
              <p className="text-sm text-ink-soft">
                共 {summary.reviewed} 張
                {summary.quizAsked > 0
                  ? `・答題正確率 ${summary.accuracy}%（答對 ${summary.quizCorrect} / 作答 ${summary.quizAsked}）`
                  : '・這一輪沒有需要作答的卡（熟卡快速複習）'}
              </p>
              <div className="grid grid-cols-4 gap-2 text-xs">
                <div className="rounded-xl bg-danger-soft py-2 text-danger">
                  忘了
                  <div className="text-base font-bold">{summary.again}</div>
                </div>
                <div className="rounded-xl bg-warning-soft py-2 text-warning">
                  困難
                  <div className="text-base font-bold">{summary.hard}</div>
                </div>
                <div className="rounded-xl bg-primary-soft py-2 text-primary-ink">
                  記得
                  <div className="text-base font-bold">{summary.good}</div>
                </div>
                <div className="rounded-xl bg-success-soft py-2 text-success">
                  簡單
                  <div className="text-base font-bold">{summary.easy}</div>
                </div>
              </div>
              <p className="text-sm">新學 {summary.newLearned} 個字</p>
              {summary.nextDueDistribution.length > 0 ? (
                <ul className="flex flex-wrap justify-center gap-2 text-xs text-ink-soft">
                  {summary.nextDueDistribution.map((row) => (
                    <li key={row.label} className="rounded-full bg-surface-2 px-2 py-1">
                      下次 {row.label}：{row.count} 張
                    </li>
                  ))}
                </ul>
              ) : null}
            </>
          ) : null}
          <div className="flex flex-wrap justify-center gap-2">
            <Button
              onClick={async () => {
                session.reset();
                const items = await session.start();
                if (items.length === 0) navigate('/');
              }}
            >
              再來一輪
            </Button>
            <Button variant="secondary" onClick={() => navigate('/')}>
              回首頁
            </Button>
            <Button variant="ghost" onClick={() => navigate('/practice')}>
              去練習
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  const current = session.current!;
  const word = current.itemType === 'word' ? dataset.wordsById.get(current.itemId) : undefined;
  const counter = current.itemType === 'counter' ? dataset.countersById.get(current.itemId) : undefined;
  const itemKey = `${current.itemType}:${current.itemId}`;
  const progressLabel = `第 ${session.index + 1} / ${session.items.length} 張`;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <span className="text-xs text-ink-soft">{progressLabel}</span>
        <div className="flex-1">
          <ProgressBar value={session.index} max={Math.max(1, session.items.length)} label="本輪進度" />
        </div>
        <IconButton label="撤銷上一張評分" onClick={() => void session.undo()} disabled={!session.canUndo}>
          <UndoIcon size={20} />
        </IconButton>
      </div>

      <Flashcard
        key={`${current.card.key}:${session.index}`}
        itemType={current.itemType}
        itemId={current.itemId}
        direction={current.direction}
        card={current.card}
        word={word}
        counter={counter}
        showReading={settings.showReading}
        scheduler={scheduler}
        starred={stars.has(itemKey)}
        question={
          needsQuiz(current.card)
            ? buildStudyQuestion(
                { words: dataset.words, counters: dataset.counters },
                current.card,
                `${current.card.key}-${current.card.reps}`,
              )
            : null
        }
        busy={busy}
        onToggleStar={async () => {
          await toggleStar(current.itemType, current.itemId, new Date());
          await refresh();
        }}
        onAddToDeck={() => setDeckTarget(itemKey)}
        onAddToWrongbook={async () => {
          await addToWrongbook(current.itemType, current.itemId, 'meaning', new Date());
          await refresh();
        }}
        onUndo={() => void session.undo()}
        inWrongbook={wrongbook.some((row) => row.itemKey === itemKey && row.resolvedAt === null)}
        onGrade={grade}
      />

      <div className="flex items-center justify-between text-xs text-ink-soft">
        <span>1–4 評分・空白鍵翻面・Z 撤銷</span>
        <span>
          本輪最多 {SESSION_SIZE} 張・已載入 {session.items.length}
        </span>
      </div>

      {word && cardsByItem.get(word.id)?.some((card) => card.lapses >= 6) ? (
        <Alert tone="warning" title="這是頑固字">
          已忘記多次。放慢速度、大聲唸出來會更有效。
        </Alert>
      ) : null}

      <DeckPickerDialog open={deckTarget !== null} onClose={() => setDeckTarget(null)} itemKey={deckTarget} />
    </div>
  );
}
