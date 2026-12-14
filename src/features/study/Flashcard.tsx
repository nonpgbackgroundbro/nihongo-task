import { useEffect, useMemo, useState } from 'react';
import type { CardState } from '../../domain/card';
import type { CounterItem, GradeValue, Word } from '../../domain/types';
import { GRADE_LABEL, previewGrades, type Scheduler } from '../../domain/srs';
import { Badge, Button, Card, IconButton, cx } from '../../ui/primitives';
import { RubyText } from '../../ui/RubyText';
import { useSpeech, speechTextForReading } from '../speech';
import { isLeech } from '../../domain/mastery';
import { counterLabel } from '../../domain/quiz';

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
  onToggleStar: () => void;
  onGrade: (grade: GradeValue) => void;
  onAddToDeck: () => void;
  onAddToWrongbook: () => void;
  onUndo: () => void;
  inWrongbook: boolean;
  busy?: boolean;
}

export function Flashcard({
  itemType,
  direction,
  card,
  word,
  counter,
  showReading,
  scheduler,
  starred,
  onToggleStar,
  onGrade,
  onAddToDeck,
  onAddToWrongbook,
  onUndo,
  inWrongbook,
  busy,
}: FlashcardProps) {
  const [flipped, setFlipped] = useState(false);
  const speech = useSpeech();
  const now = useMemo(() => new Date(), [card.key, flipped]);

  const previews = useMemo(
    () => (scheduler ? previewGrades(scheduler, card, now) : []),
    [scheduler, card, now],
  );

  const frontJp = itemType === 'word' ? (word?.jp ?? '') : counterLabel(counter!);
  const reading = itemType === 'word' ? (word?.reading ?? '') : (counter?.reading ?? '');
  const meaning = itemType === 'word' ? (word?.zh ?? '') : (counter?.meaning ?? '');
  const speak = () => speech.speak(speechTextForReading(reading));

  useEffect(() => {
    setFlipped(false);
  }, [card.key]);

  const autoPlayed = useMemo(() => new Set<string>(), []);
  useEffect(() => {
    if (!flipped) return;
    // 自動播放發音（設定開啟時）
    const key = card.key;
    if (autoPlayed.has(key)) return;
    autoPlayed.add(key);
    if (showReading) return;
  }, [flipped, card.key, autoPlayed, showReading]);

  const flip = () => setFlipped((value) => !value);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
      if (event.code === 'Space' || event.key === 'Enter') {
        if (!flipped) {
          event.preventDefault();
          flip();
        } else if (event.key === 'Enter') {
          event.preventDefault();
          flip();
        }
        return;
      }
      if (event.key === 'z' || event.key === 'Z') {
        event.preventDefault();
        onUndo();
        return;
      }
      if (!flipped) return;
      const map: Record<string, GradeValue> = { '1': 1, '2': 2, '3': 3, '4': 4 };
      const grade = map[event.key];
      if (grade) {
        event.preventDefault();
        onGrade(grade);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [flipped, onGrade, onUndo]);

  return (
    <div className="flex flex-col gap-3">
      <Card className="nt-flip flex min-h-[46dvh] flex-col items-center justify-center gap-4 text-center">
        <div className="flex items-center gap-2 text-xs text-ink-soft">
          <Badge tone="neutral">{direction === 'read' ? '量詞讀音' : direction === 'jp2zh' ? '日→中' : direction === 'zh2jp' ? '中→日' : '聽音'}</Badge>
          {isLeech(card) ? <Badge tone="danger">🔥 頑固字</Badge> : null}
          {card.state === 'new' ? <Badge tone="primary">新卡</Badge> : null}
        </div>

        {flipped ? (
          <div className="flex w-full flex-col items-center gap-3">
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
              <span aria-hidden>🔊</span>
            </IconButton>
          ) : null}
          <IconButton label={starred ? '取消收藏' : '加入收藏'} onClick={onToggleStar} aria-pressed={starred}>
            <span aria-hidden>{starred ? '★' : '☆'}</span>
          </IconButton>
          <IconButton label="加入牌組" onClick={onAddToDeck}>
            <span aria-hidden>＋🗂</span>
          </IconButton>
          <IconButton
            label={inWrongbook ? '已在錯題本' : '加入錯題本'}
            onClick={onAddToWrongbook}
            disabled={inWrongbook}
          >
            <span aria-hidden>{inWrongbook ? '✅' : '📝'}</span>
          </IconButton>
        </div>
      </Card>

      {flipped ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {previews.map((preview) => (
            <button
              key={preview.grade}
              type="button"
              disabled={busy}
              onClick={() => onGrade(preview.grade)}
              className={cx(
                'flex min-h-16 flex-col items-center justify-center rounded-xl border px-2 py-2 text-sm font-semibold transition-colors disabled:opacity-50',
                preview.grade === 1 && 'border-danger bg-danger-soft text-danger',
                preview.grade === 2 && 'border-warning bg-warning-soft text-warning',
                preview.grade === 3 && 'border-primary bg-primary-soft text-primary-ink',
                preview.grade === 4 && 'border-success bg-success-soft text-success',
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
