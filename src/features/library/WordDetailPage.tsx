import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useStore } from '../../app/store';
import { Alert, Badge, Button, Card, EmptyState, IconButton } from '../../ui/primitives';
import { RubyText } from '../../ui/RubyText';
import { classifyMastery } from '../../domain/mastery';
import { toggleStar } from '../../db/repository';
import { formatDueLabel } from '../../domain/srs';
import { useSpeech, speechTextForReading } from '../speech';
import { DeckPickerDialog } from './DeckPickerDialog';
import { ArrowLeftIcon, FolderPlusIcon, SpeakerIcon, StarIcon } from '../../ui/icons';

export function WordDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { dataset, cardsByItem, settings, stars, refresh, logs } = useStore();
  const speech = useSpeech();
  const navigate = useNavigate();
  const [deckOpen, setDeckOpen] = useState(false);

  const word = id ? dataset.wordsById.get(id) : undefined;

  const history = useMemo(() => {
    if (!word) return [];
    return logs
      .filter((log) => log.itemId === word.id)
      .sort((a, b) => b.reviewedAt - a.reviewedAt)
      .slice(0, 12);
  }, [logs, word]);

  const preview = useMemo(
    () =>
      word
        ? dataset.words.filter(
            (entry) =>
              entry.lesson <= settings.lessonMax &&
              entry.id !== word.id &&
              entry.zh !== word.zh &&
              entry.pos[0] === word.pos[0],
          ).slice(0, 6)
        : [],
    [dataset.words, settings.lessonMax, word],
  );

  if (!word) {
    return (
      <EmptyState
        title="找不到這個單字"
        description="資料集可能已更新，這個 id 已不存在。"
        action={<Button onClick={() => navigate('/library')}>回單字庫</Button>}
      />
    );
  }

  const cards = cardsByItem.get(word.id) ?? [];
  const mastery = classifyMastery(cards, settings.enabledDirections);
  const itemKey = `word:${word.id}`;
  const starred = stars.has(itemKey);
  const homographs = word.homographGroup ? (dataset.homographMembers.get(word.homographGroup) ?? []) : [];
  const synonyms = word.synonymGroup ? (dataset.synonymMembers.get(word.synonymGroup) ?? []) : [];
  const now = new Date();

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <Button variant="ghost" onClick={() => navigate(-1)} className="inline-flex items-center gap-1">
          <ArrowLeftIcon size={18} />
          返回
        </Button>
      </div>

      <Card className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="jp text-3xl font-bold">
              <RubyText jp={word.jp} reading={word.reading} show={settings.showReading} />
            </p>
            <p className="jp text-base text-ink-soft">{word.reading}</p>
          </div>
          <div className="flex gap-1">
            {speech.available ? (
              <IconButton label="播放發音" onClick={() => speech.speak(speechTextForReading(word.reading))}>
                <SpeakerIcon size={20} />
              </IconButton>
            ) : null}
            <IconButton
              label={starred ? '取消收藏' : '加入收藏'}
              aria-pressed={starred}
              onClick={async () => {
                await toggleStar('word', word.id, new Date());
                await refresh();
              }}
            >
              <StarIcon size={20} filled={starred} />
            </IconButton>
            <IconButton label="加入牌組" onClick={() => setDeckOpen(true)}>
              <FolderPlusIcon size={20} />
            </IconButton>
          </div>
        </div>

        <p className="text-xl font-semibold text-primary-ink">{word.zh}</p>
        <div className="flex flex-wrap gap-1">
          {word.pos.map((pos) => (
            <Badge key={pos}>{pos}</Badge>
          ))}
          <Badge tone="neutral">第 {word.lesson} 課</Badge>
          {word.kanaOnly ? <Badge tone="neutral">假名</Badge> : null}
          {word.boundForm ? <Badge tone="warning">接頭／接尾</Badge> : null}
          {homographs.length > 1 ? <Badge tone="warning">同形 {homographs.length} 筆</Badge> : null}
          {synonyms.length > 1 ? <Badge tone="warning">同義 {synonyms.length} 筆</Badge> : null}
        </div>

        {word.hasExample ? (
          <div className="rounded-xl bg-surface-2 px-3 py-3">
            <p className="jp text-base">{word.example}</p>
            <p className="mt-1 text-sm text-ink-soft">{word.exampleZh}</p>
            {speech.available ? (
              <Button
                variant="ghost"
                className="mt-2 inline-flex items-center gap-1.5"
                onClick={() => speech.speak(word.example)}
              >
                <SpeakerIcon size={18} />
                朗讀例句
              </Button>
            ) : null}
          </div>
        ) : (
          <Alert tone="info">這筆資料沒有例句。</Alert>
        )}
      </Card>

      <Card className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold">學習狀態</h2>
        <p className="text-sm">
          掌握度：
          {mastery === 'new' ? '未學' : mastery === 'learning' ? '學習中' : '熟悉'}
        </p>
        {cards.length === 0 ? (
          <p className="text-sm text-ink-soft">尚未建立卡片。</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {cards.map((card) => (
              <li key={card.key} className="flex items-center justify-between gap-2 rounded-xl border border-line px-3 py-2 text-sm">
                <span>
                  {card.direction === 'jp2zh' ? '日→中' : card.direction === 'zh2jp' ? '中→日' : card.direction === 'listen' ? '聽音' : '量詞讀音'}
                </span>
                <span className="text-ink-soft">
                  {card.state === 'new' ? '新卡' : `下次 ${formatDueLabel(card.dueAt, now)}`}
                </span>
                <span className="text-ink-soft">穩定度 {card.stability.toFixed(1)} 天</span>
                {card.lapses >= 6 ? <Badge tone="danger">頑固</Badge> : null}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {history.length > 0 ? (
        <Card className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold">複習歷史（最近 {history.length} 筆）</h2>
          <ul className="flex flex-col gap-1 text-sm">
            {history.map((log) => (
              <li key={log.id} className="flex items-center justify-between">
                <span className="text-ink-soft">{new Date(log.reviewedAt).toLocaleString('zh-TW')}</span>
                <span>{['', '忘了', '困難', '記得', '簡單'][log.grade]}</span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {(homographs.length > 1 || synonyms.length > 1) ? (
        <Card className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold">相關單字</h2>
          {homographs.length > 1 ? (
            <div>
              <p className="text-xs text-ink-soft">同形（{word.jp}）</p>
              <ul className="flex flex-wrap gap-2">
                {homographs
                  .filter((entry) => entry.id !== word.id)
                  .map((entry) => (
                    <li key={entry.id}>
                      <Link to={`/library/${entry.id}`} className="text-sm font-semibold text-primary">
                        {entry.jp}（{entry.reading}）第 {entry.lesson} 課
                      </Link>
                    </li>
                  ))}
              </ul>
            </div>
          ) : null}
          {synonyms.length > 1 ? (
            <div>
              <p className="text-xs text-ink-soft">同義（{word.zh}）</p>
              <ul className="flex flex-wrap gap-2">
                {synonyms
                  .filter((entry) => entry.id !== word.id)
                  .map((entry) => (
                    <li key={entry.id}>
                      <Link to={`/library/${entry.id}`} className="text-sm font-semibold text-primary">
                        {entry.jp}（{entry.reading}）第 {entry.lesson} 課
                      </Link>
                    </li>
                  ))}
              </ul>
            </div>
          ) : null}
        </Card>
      ) : null}

      {preview.length > 0 ? (
        <Card className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold">同詞性相近單字</h2>
          <ul className="flex flex-wrap gap-2 text-sm">
            {preview.map((entry) => (
              <li key={entry.id}>
                <Link to={`/library/${entry.id}`} className="font-semibold text-primary">
                  {entry.jp}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <DeckPickerDialog open={deckOpen} onClose={() => setDeckOpen(false)} itemKey={itemKey} />
    </div>
  );
}
