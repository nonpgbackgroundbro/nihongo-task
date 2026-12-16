import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../../app/store';
import { Alert, Badge, Button, Card, EmptyState, IconButton, ProgressBar, cx } from '../../ui/primitives';
import { usePracticeSession } from './usePracticeSession';
import { KanaInput } from './KanaInput';
import { useSpeech, speechTextForReading } from '../speech';
import { ArrowRightIcon, CheckCircleIcon, CheckIcon, CloseIcon, SpeakerIcon } from '../../ui/icons';

const OPTION_KEYS = ['1', '2', '3', '4'];

export function PracticeSessionPage() {
  const { dataset, settings } = useStore();
  const practice = usePracticeSession();
  const speech = useSpeech();
  const navigate = useNavigate();
  const [input, setInput] = useState('');
  const [showHint, setShowHint] = useState(false);
  const nextBoxRef = useRef<HTMLDivElement>(null);

  const question = practice.current;
  const feedback = practice.feedback;

  useEffect(() => {
    setInput('');
    setShowHint(false);
  }, [question?.id]);

  useEffect(() => {
    if (!feedback) return;
    const button = nextBoxRef.current?.querySelector<HTMLButtonElement>('button');
    button?.focus();
  }, [feedback]);

  useEffect(() => {
    if (!question?.speakText || !speech.available) return;
    if (practice.mode === 'dictation' || practice.mode === 'listen' || practice.mode === 'counter-listen-num') {
      speech.speak(speechTextForReading(question.speakText));
    }
    // 只在題目換新時自動播一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [question?.id]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement) return;
      if (feedback) {
        if (event.key === 'Enter' || event.key === ' ' || event.key === 'n') {
          event.preventDefault();
          practice.next();
        }
        return;
      }
      if (!question?.options) return;
      const index = OPTION_KEYS.indexOf(event.key);
      if (index >= 0 && index < question.options.length) {
        event.preventDefault();
        void practice.submitChoice(index);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [feedback, practice, question]);

  if (practice.questions.length === 0) {
    return (
      <EmptyState
        title="這個範圍沒有題目"
        description="可能是範圍內沒有符合條件的單字。換個範圍或先學幾個新字。"
        action={<Button onClick={() => navigate('/practice')}>換個範圍</Button>}
      />
    );
  }

  if (practice.summary) {
    const summary = practice.summary;
    return (
      <div className="flex flex-col gap-4">
        <Card className="nt-pop flex flex-col items-center gap-3 text-center">
          <h2 className="text-lg font-bold">練習結算</h2>
          <p className="text-3xl font-bold text-primary">
            {summary.correct} / {summary.total}
          </p>
          <p className="text-sm text-ink-soft">正確率 {summary.accuracy}%</p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button onClick={practice.redoWrong} disabled={summary.wrong.length === 0}>
              重做錯題（{summary.wrong.length}）
            </Button>
            <Button variant="secondary" onClick={() => practice.restart()}>
              再來一輪
            </Button>
            <Button variant="ghost" onClick={() => navigate('/practice')}>
              換模式
            </Button>
          </div>
        </Card>

        {summary.wrong.length > 0 ? (
          <Card className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold">答錯清單</h3>
            <ul className="flex flex-col gap-2">
              {summary.wrong.map((item) => {
                const word = item.itemType === 'word' ? dataset.wordsById.get(item.itemId) : undefined;
                const counter = item.itemType === 'counter' ? dataset.countersById.get(item.itemId) : undefined;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      className="flex w-full items-center justify-between gap-2 rounded-xl border border-line px-3 py-2 text-left text-sm"
                      onClick={() =>
                        word ? navigate(`/library/${word.id}`) : navigate(`/counters?cat=${encodeURIComponent(counter?.cat ?? '')}`)
                      }
                    >
                      <span>
                        <span className="jp font-semibold">{word?.jp ?? `${counter?.num ?? ''}${counter?.counter ?? ''}`}</span>
                        <span className="ml-2 text-ink-soft">{word?.zh ?? counter?.reading}</span>
                      </span>
                      <ArrowRightIcon size={16} className="shrink-0 text-ink-soft" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </Card>
        ) : (
          <Alert tone="success">全部答對，很不錯！</Alert>
        )}
      </div>
    );
  }

  if (!question) {
    return <EmptyState title="題目載入失敗" action={<Button onClick={() => navigate('/practice')}>重新選擇</Button>} />;
  }

  const word = question.itemType === 'word' ? dataset.wordsById.get(question.itemId) : undefined;
  const counter = question.itemType === 'counter' ? dataset.countersById.get(question.itemId) : undefined;
  const isInputMode = question.mode === 'dictation';
  const selectedIndex = feedback && question.options ? question.options.indexOf(feedback.selected) : -1;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <span className="text-xs text-ink-soft">
          第 {practice.index + 1} / {practice.questions.length} 題
        </span>
        <div className="flex-1">
          <ProgressBar value={practice.index} max={practice.questions.length} label="練習進度" />
        </div>
        <Button variant="ghost" onClick={() => navigate('/practice')}>
          結束
        </Button>
      </div>

      <Card className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <Badge tone="primary">{question.promptLabel}</Badge>
          {question.promptHint && practice.mode === 'zh2jp' ? (
            <Badge tone="warning">提示：{question.promptHint}</Badge>
          ) : null}
        </div>

        {question.speakText ? (
          <div className="flex flex-col items-center gap-2">
            {speech.available ? (
              <IconButton
                label="重播發音"
                className="size-16 bg-primary-soft"
                onClick={() => speech.speak(speechTextForReading(question.speakText!))}
              >
                <SpeakerIcon size={28} />
              </IconButton>
            ) : null}
            <p className="text-sm text-ink-soft">{question.promptText}</p>
          </div>
        ) : (
          <p className="jp text-center text-3xl font-bold">{question.promptText}</p>
        )}

        {isInputMode ? (
          <div className="flex flex-col gap-2">
            <KanaInput
              value={input}
              onChange={setInput}
              onSubmit={(value) => void practice.submitInput(value)}
              disabled={feedback !== null}
              label="輸入假名答案"
              autoFocus
            />
            <p className="text-xs text-ink-soft">
              可用羅馬字輸入，會自動轉成假名；也可用系統日文輸入法。
            </p>
            {question.mode === 'dictation' && settings.dictationHint ? (
              <button
                type="button"
                className="min-h-11 rounded-xl border border-line text-sm"
                onClick={() => setShowHint((value) => !value)}
              >
                {showHint ? `提示：${question.note ?? ''}` : '顯示中文提示'}
              </button>
            ) : null}
            <Button block onClick={() => void practice.submitInput(input)} disabled={feedback !== null || !input.trim()}>
              送出
            </Button>
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {question.options!.map((option, index) => {
              const isAnswer = index === question.answerIndex;
              const isAccepted = question.acceptedIndexes.includes(index);
              const isSelected = index === selectedIndex;
              const state = !feedback
                ? 'idle'
                : isAnswer || isAccepted
                  ? 'correct'
                  : isSelected
                    ? 'wrong'
                    : 'idle';
              return (
                <li key={`${question.id}-${index}`}>
                  <button
                    type="button"
                    disabled={feedback !== null}
                    onClick={() => void practice.submitChoice(index)}
                    className={cx(
                      'flex min-h-12 w-full items-center gap-3 rounded-xl border px-3 py-2 text-left',
                      state === 'idle' && 'border-line bg-surface',
                      state === 'correct' && 'border-success bg-success-soft',
                      state === 'wrong' && 'border-danger bg-danger-soft',
                    )}
                  >
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-surface-2 text-xs font-bold">
                      {index + 1}
                    </span>
                    <span className="jp flex-1 text-base">{option}</span>
                    {state === 'correct' ? (
                      <span className="inline-flex shrink-0 items-center gap-1 text-success">
                        <CheckIcon size={16} />
                        正確
                      </span>
                    ) : null}
                    {state === 'wrong' ? (
                      <span className="inline-flex shrink-0 items-center gap-1 text-danger">
                        <CloseIcon size={16} />
                        你選的
                      </span>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <div aria-live="polite">
        {feedback ? (
          <Card className={cx('nt-pop flex flex-col gap-2')}>
            <div className={cx('flex items-center gap-2 text-base font-bold', feedback.correct ? 'text-success' : 'text-danger')}>
              {feedback.correct ? <CheckCircleIcon size={18} /> : <CloseIcon size={18} />}
              {feedback.correct ? '答對了' : `答錯了，正確答案：${question.answer}`}
            </div>
            {practice.mode === 'listen' || practice.mode === 'dictation' ? null : (
              <p className="text-sm">
                正解：
                <span className="jp font-semibold">{question.answer}</span>
                {question.answerReading && question.answerReading !== question.answer ? (
                  <span className="jp ml-2 text-ink-soft">{question.answerReading}</span>
                ) : null}
              </p>
            )}
            {word ? (
              <>
                <p className="text-sm">
                  <span className="jp font-semibold">{word.jp}</span>
                  <span className="jp ml-2 text-ink-soft">{word.reading}</span>
                  <span className="ml-2">{word.zh}</span>
                </p>
                {word.hasExample ? (
                  <div className="rounded-xl bg-surface-2 px-3 py-2">
                    <p className="jp text-sm">{word.example}</p>
                    <p className="text-xs text-ink-soft">{word.exampleZh}</p>
                  </div>
                ) : null}
              </>
            ) : null}
            {feedback.syncedSynonym ? <Alert tone="info">{feedback.syncedSynonym}</Alert> : null}
            {question.note && !feedback.correct ? <p className="text-xs text-ink-soft">{question.note}</p> : null}
            {!feedback.correct ? (
              <p className="text-xs text-ink-soft">已自動加入錯題本，連續答對 3 次會自動移出。</p>
            ) : null}
            <div ref={nextBoxRef}>
              <Button block onClick={practice.next}>
                下一題
              </Button>
            </div>
          </Card>
        ) : (
          <p className="text-center text-xs text-ink-soft">
            {isInputMode ? '輸入後按 Enter 或「送出」' : '點選答案，或按鍵盤 1–4'}
          </p>
        )}
      </div>

      {word ? (
        <p className="text-center text-xs text-ink-soft">
          這一題若判對，仍以學習頁的四個評分按鈕安排下次複習。
        </p>
      ) : null}
      {counter ? <p className="sr-only">量詞題：{counter.cat}</p> : null}
    </div>
  );
}
