import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../../app/store';
import { Alert, Button, Card, EmptyState, Field } from '../../ui/primitives';
import { deleteDeck, saveDeck } from '../../db/repository';
import { DeckPickerDialog } from '../library/DeckPickerDialog';

export function DecksPage() {
  const { decks, dataset, refresh } = useStore();
  const navigate = useNavigate();
  const [newName, setNewName] = useState('');
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [addTo, setAddTo] = useState<string | null>(null);

  const create = async () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    await saveDeck({ id: `deck-${Date.now().toString(36)}`, name: trimmed, itemKeys: [], createdAt: Date.now(), updatedAt: Date.now() });
    setNewName('');
    await refresh();
  };

  return (
    <div className="flex flex-col gap-3">
      <Card className="flex flex-col gap-3">
        <Field label="建立牌組">
          <div className="flex gap-2">
            <input
              className="min-h-11 flex-1 rounded-xl border border-line bg-surface px-3"
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              placeholder="例如：第 15 課自動詞"
              aria-label="新牌組名稱"
            />
            <Button onClick={create} disabled={!newName.trim()}>
              建立
            </Button>
          </div>
        </Field>
        <p className="text-xs text-ink-soft">
          牌組可作為練習範圍。v1 的每日 SRS 不會依牌組過濾。
        </p>
      </Card>

      {decks.length === 0 ? (
        <EmptyState
          title="還沒有牌組"
          description="到單字庫勾選幾個單字加入牌組，就能用牌組當練習範圍。"
          action={<Button onClick={() => navigate('/library')}>去單字庫</Button>}
        />
      ) : (
        <ul className="flex flex-col gap-2">
          {decks.map((deck) => {
            const words = deck.itemKeys.filter((key) => key.startsWith('word:')).length;
            return (
              <li key={deck.id}>
                <Card className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-semibold">{deck.name}</h3>
                      <p className="text-xs text-ink-soft">
                        {deck.itemKeys.length} 項（單字 {words}）・更新 {new Date(deck.updatedAt).toLocaleDateString('zh-TW')}
                      </p>
                    </div>
                  </div>
                  {renaming?.id === deck.id ? (
                    <div className="flex gap-2">
                      <input
                        className="min-h-11 flex-1 rounded-xl border border-line bg-surface px-3"
                        value={renaming.name}
                        onChange={(event) => setRenaming({ id: deck.id, name: event.target.value })}
                        aria-label="牌組新名稱"
                      />
                      <Button
                        onClick={async () => {
                          await saveDeck({ ...deck, name: renaming.name.trim() || deck.name, updatedAt: Date.now() });
                          setRenaming(null);
                          await refresh();
                        }}
                      >
                        儲存
                      </Button>
                      <Button variant="ghost" onClick={() => setRenaming(null)}>
                        取消
                      </Button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        onClick={() =>
                          navigate(`/practice/session?mode=jp2zh&count=10&scope=deck&value=${deck.id}`)
                        }
                        disabled={deck.itemKeys.length === 0}
                      >
                        練習
                      </Button>
                      <Button variant="secondary" onClick={() => setRenaming({ id: deck.id, name: deck.name })}>
                        改名
                      </Button>
                      <Button variant="secondary" onClick={() => setAddTo(deck.id)}>
                        加入單字
                      </Button>
                      <Button
                        variant="danger"
                        onClick={async () => {
                          if (!window.confirm(`確定要刪除牌組「${deck.name}」？`)) return;
                          await deleteDeck(deck.id);
                          await refresh();
                        }}
                      >
                        刪除
                      </Button>
                    </div>
                  )}
                  {deck.itemKeys.length > 0 ? (
                    <ul className="flex flex-wrap gap-1 text-xs">
                      {deck.itemKeys.slice(0, 12).map((key) => {
                        const word = key.startsWith('word:') ? dataset.wordsById.get(key.split(':')[1]!) : undefined;
                        const id = key.split(':')[1];
                        return (
                          <li key={key} className="rounded-full bg-surface-2 px-2 py-1">
                            {word?.jp ?? id}
                          </li>
                        );
                      })}
                      {deck.itemKeys.length > 12 ? <li className="px-2 py-1">…共 {deck.itemKeys.length} 項</li> : null}
                    </ul>
                  ) : (
                    <Alert tone="info">這個牌組還沒有單字。</Alert>
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      {addTo ? (
        <DeckPickerDialog
          open
          onClose={() => setAddTo(null)}
          itemKeys={[]}
        />
      ) : null}
    </div>
  );
}
