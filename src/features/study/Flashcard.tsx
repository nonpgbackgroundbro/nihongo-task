import { useEffect, useMemo, useState } from 'react';
import type { CardState } from '../../domain/card';
import type { CounterItem, GradeValue, Word } from '../../domain/types';
import { GRADE_LABEL, previewGrades, type Scheduler } from '../../domain/srs';
import { Badge, Button, Card, IconButton, cx } from '../../ui/primitives';
import { RubyText } from '../../ui/RubyText';
import { useSpeech, speechTextForReading } from '../speech';
import { isLeech } from '../../domain/mastery';
import { counterLabel, gradeChoice, type Question } from '../../domain/quiz';
import { CheckCircleIcon, CloseIcon, FlameIcon, FolderPlusIcon, NotebookIcon, SpeakerIcon, StarIcon } from '../../ui/icons';

export interface FlashcardProps {
  itemType: 'word' | 'counter';
  itemId: string;
  direction: string;
  card: CardState;
  word: Word | undefined;
  counter: CounterItem | undefined;
  showReading: boolean;
  scheduler: Scheduler | null;
  starred: boolean;
  /** 需要先作答的 4 選 1 題目；null 表示直接翻面自評。 */
  question: Question | null;
  onToggleStar: () => void;
  onGrade: (grade: GradeValue, quizCorrect?: boolean | null) => void;
  onAddToDeck: () => void;
  onAddToWrongbook: () => void;
  onUndo: () => void;
  inWrongbook: boolean;
  busy?: boolean;
}

const DIRECTION_LABEL: Record<string, string> = {
  read: '量詞讀音',
  jp2zh: '日→中',
  zh2jp: '中→日',
  listen: '聽音',
};

export function Flashcard({
  itemType,
  direction,
  card,
  word,
  counter,
  showReading,
  scheduler,
  starred,
  question,
  onToggleStar,
  onGrade,
  onAddToDeck,
  onAddToWrongbook,
  onUndo,
  inWrongbook,
  busy,
}: FlashcardProps) {
  const [flipped, setFlipped] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [answered, setAnswered] = useState(false);
  const speech = useSpeech();
  const now = useMemo(() => new Date(), [card.key, flipped, answered]);

  const previews = useMemo(
    () => (scheduler ? previewGrades(scheduler, card, now) : []),
    [scheduler, card, now],
  );

  const frontJp = itemType === 'word' ? (word?.jp ?? '') : counterLabel(counter!);
  const reading = itemType === 'word' ? (word?.reading ?? '') : (counter?.reading ?? '');
  const meaning = itemType === 'word' ? (word?.zh ?? '') : (counter?.meaning ?? '');
  const speak = () => speech.speak(speechTextForReading(reading));

  const quizActive = question !== null && !answered;
  const revealed = flipped || answered;
  const correct = question !== null && selected !== null ? gradeChoice(question, selected) : null;
  const suggestedGrade: GradeValue | null = correct === null ? null : correct ? 3 : 1;
  const correctOption = question?.answerIndex != null ? question.options?.[question.answerIndex] : undefined;

  useEffect(() => {
    setFlipped(false);
    setSelected(null);
    setAnswered(false);
  }, [card.key]);

  // 聽音題自動播放一次；被瀏覽器攔下時，畫面上仍有手動播放鍵。
  useEffect(() => {
    if (!question || question.mode !== 'listen' || !question.speakText) return;
    speech.speak(speechTextForReading(question.speakText));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card.key, question?.mode]);

  const flip = () => setFlipped((value) => !value);

  const answer = (index: number) => {
    if (!question || answered) return;
    setSelected(index);
    setAnswered(true);
  };

  const skip = () => {
    setSelected(null);
    setAnswered(true);
  };

  const submitGrade = (grade: GradeValue) => {
    if (!answered && question) return;
    onGrade(grade, question ? correct : null);
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
      if (event.key === 'z' || event.key === 'Z') {
        event.preventDefault();
        onUndo();
        return;
      }
      if (quizActive) {
        const index = Number(event.key) - 1;
        if (Number.isInteger(index) && index >= 0 && (question?.options?.length ?? 0) > index) {
          event.preventDefault();
          answer(index);
        }
        return;
      }
      if (!revealed) {
        if (event.code === 'Space' || event.key === 'Enter') {
          event.preventDefault();
          flip();
        }
        return;
      }
      if (event.code === 'Space' || event.key === 'Enter') {
        event.preventDefault();
        if (event.key === 'Enter') flip();
        return;
      }
      const map: Record<string, GradeValue> = { '1': 1, '2': 2, '3': 3, '4': 4 };
      const grade = map[event.key];
      if (grade) {
        event.preventDefault();
        submitGrade(grade);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <div className="flex flex-col gap-3">
      <Card className="nt-flip flex min-h-[46dvh] flex-col items-center justify-center gap-4 text-center">
        <div className="flex items-center gap-2 text-xs text-ink-soft">
          <Badge tone="neutral">{DIRECTION_LABEL[direction] ?? direction}</Badge>
          {isLeech(card) ? (
            <Badge tone="danger" className="inline-flex items-center gap-1">
              <FlameIcon size={13} />
              頑固字
            </Badge>
          ) : null}
          {card.state === 'new' ? <Badge tone="primary">新卡</Badge> : null}
        </div>

        {quizActive ? (
          <div className="flex w-full flex-col items-center gap-3">
            <p className="text-xs font-semibold text-ink-soft">{question.promptLabel}</p>
            {question.mode === 'listen' ? (
              <>
                <p className="jp flex items-center gap-2 text-3xl font-bold">
                  <SpeakerIcon size={28} />
                  聽發音
                </p>
                <Button variant="secondary" onClick={speak}>
                  再播放一次
                </Button>
              </>
            ) : question.mode === 'zh2jp' ? (
              <p className="text-3xl font-bold leading-tight">{question.promptText}</p>
            ) : (
              <p className="jp font-bold leading-tight" style={{ fontSize: 'clamp(2.5rem, 12vw, 4rem)' }}>
                {question.mode === 'jp2zh' && itemType === 'word' ? (
                  <RubyText jp={frontJp} reading={reading} show={showReading} />
                ) : (
                  question.promptText
                )}
              </p>
            )}
            {question.promptHint ? <p className="text-xs text-ink-soft">提示：{question.promptHint}</p> : null}
            <button
              type="button"
              onClick={skip}
              className="min-h-11 text-xs text-ink-soft underline underline-offset-2"
            >
              不確定，直接看答案（不計入答對率）
            </button>
          </div>
        ) : revealed ? (
          <div className="flex w-full flex-col items-center gap-3">
            {question ? (
              <p
                className={cx(
                  'flex items-center gap-1.5 text-base font-bold',
                  correct ? 'text-success' : 'text-danger',
                )}
              >
                {correct ? (
                  <CheckCircleIcon size={18} />
                ) : selected === null ? null : (
                  <CloseIcon size={18} />
                )}
                {correct
                  ? '答對了'
                  : selected === null
                    ? '未作答'
                    : `答錯了，正解：${correctOption ?? ''}`}
              </p>
            ) : null}
            <p className="jp text-4xl font-bold leading-tight">
              {showReading ? <RubyText jp={frontJp} reading={reading} show={false} /> : frontJp}
            </p>
            <p className="text-2xl font-semibold text-primary-ink">{meaning}</p>
            <p className="jp text-lg text-ink-soft">{reading}</p>
            <div className="flex flex-wrap justify-center gap-1">
              {word?.pos.map((pos) => (
                <Badge key={pos} tone="neutral">
                  {pos}
                </Badge>
              ))}
            </div>
            {word?.hasExample ? (
              <div className="mt-2 w-full rounded-xl bg-surface-2 px-3 py-3 text-left">
                <p className="jp text-base">{word.example}</p>
                <p className="mt-1 text-sm text-ink-soft">{word.exampleZh}</p>
              </div>
            ) : null}
            {itemType === 'counter' && counter?.irregular ? (
              <p className="text-xs text-warning">易錯讀音，注意促音與濁音。</p>
            ) : null}
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3">
            <p className="jp font-bold leading-tight" style={{ fontSize: 'clamp(2.5rem, 12vw, 4rem)' }}>
              {itemType === 'counter' ? frontJp : <RubyText jp={frontJp} reading={reading} show={showReading} />}
            </p>
            <p className="text-sm text-ink-soft">點一下或按空白鍵看答案</p>
          </div>
        )}

        <div className="mt-2 flex items-center gap-1">
          {speech.available ? (
            <IconButton label="播放發音" onClick={speak}>
              <SpeakerIcon size={20} />
            </IconButton>
          ) : null}
          <IconButton label={starred ? '取消收藏' : '加入收藏'} onClick={onToggleStar} aria-pressed={starred}>
            <StarIcon size={20} filled={starred} />
          </IconButton>
          <IconButton label="加入牌組" onClick={onAddToDeck}>
            <FolderPlusIcon size={20} />
          </IconButton>
          <IconButton
            label={inWrongbook ? '已在錯題本' : '加入錯題本'}
            onClick={onAddToWrongbook}
            disabled={inWrongbook}
          >
            {inWrongbook ? <CheckCircleIcon size={20} /> : <NotebookIcon size={20} />}
          </IconButton>
        </div>
      </Card>

      {quizActive ? (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2" data-study-quiz>
          {question.options?.map((option, index) => (
            <button
              key={option}
              type="button"
              data-option={index}
              disabled={busy}
              onClick={() => answer(index)}
              className="flex min-h-14 items-center justify-center rounded-xl border border-line bg-surface px-3 py-2 text-base font-semibold transition-colors hover:bg-surface-2 disabled:opacity-50"
            >
              <span className="mr-2 text-xs text-ink-soft">{index + 1}</span>
              <span className={question.mode === 'zh2jp' || question.mode === 'listen' ? 'jp' : ''}>{option}</span>
            </button>
          ))}
        </div>
      ) : revealed ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {previews.map((preview) => (
            <button
              key={preview.grade}
              type="button"
              disabled={busy}
              onClick={() => submitGrade(preview.grade)}
              className={cx(
                'flex min-h-16 flex-col items-center justify-center rounded-xl border px-2 py-2 text-sm font-semibold transition-colors disabled:opacity-50',
                preview.grade === 1 && 'border-danger bg-danger-soft text-danger',
                preview.grade === 2 && 'border-warning bg-warning-soft text-warning',
                preview.grade === 3 && 'border-primary bg-primary-soft text-primary-ink',
                preview.grade === 4 && 'border-success bg-success-soft text-success',
                preview.grade === suggestedGrade && 'ring-2 ring-offset-2 ring-current',
              )}
            >
              <span>
                {preview.grade}. {GRADE_LABEL[preview.grade]}
              </span>
              <span className="text-xs font-normal opacity-80">{preview.label}</span>
            </button>
          ))}
        </div>
      ) : (
        <Button size="lg" block onClick={flip}>
          顯示答案
        </Button>
      )}
    </div>
  );
}
