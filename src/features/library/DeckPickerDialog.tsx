import { useState } from 'react';
import { useStore } from '../../app/store';
import { Button, Field } from '../../ui/primitives';
import { Dialog } from '../../ui/Dialog';
import { createDeckRecord, saveDeck } from '../../db/repository';

export function DeckPickerDialog({
  open,
  onClose,
  itemKey,
  itemKeys,
}: {
  open: boolean;
  onClose: () => void;
  itemKey?: string | null;
  itemKeys?: string[];
}) {
  const { decks, refresh } = useStore();
  const [name, setName] = useState('');
  const members = itemKeys ?? (itemKey ? [itemKey] : []);

  const create = async () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    await saveDeck(
      createDeckRecord({ name: trimmed, itemKeys: members }, new Date(), `deck-${Date.now().toString(36)}`),
    );
    setName('');
    await refresh();
  };

  const toggle = async (deckId: string, deckName: string, current: string[]) => {
    const has = members.every((key) => current.includes(key));
    const next = has
      ? current.filter((key) => !members.includes(key))
      : [...new Set([...current, ...members])];
    await saveDeck(
      { id: deckId, name: deckName, itemKeys: next, createdAt: Date.now(), updatedAt: Date.now() },
    );
    await refresh();
  };

  return (
    <Dialog open={open} onClose={onClose} title="加入牌組">
      <div className="flex flex-col gap-3">
        {members.length === 0 ? <p className="text-sm text-ink-soft">沒有選擇任何項目。</p> : null}
        <Field label="建立新牌組">
          <div className="flex gap-2">
            <input
              className="min-h-11 flex-1 rounded-xl border border-line bg-surface px-3"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="例如：第 3 課動詞"
              aria-label="牌組名稱"
            />
            <Button onClick={create} disabled={!name.trim()}>
              建立
            </Button>
          </div>
        </Field>
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">現有牌組</h3>
          {decks.length === 0 ? (
            <p className="text-sm text-ink-soft">還沒有牌組。</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {decks.map((deck) => {
                const included = members.length > 0 && members.every((key) => deck.itemKeys.includes(key));
                return (
                  <li key={deck.id} className="flex items-center justify-between gap-2 rounded-xl border border-line px-3 py-2">
                    <span className="text-sm">
                      {deck.name}
                      <span className="ml-2 text-xs text-ink-soft">{deck.itemKeys.length} 項</span>
                    </span>
                    <Button
                      variant={included ? 'secondary' : 'ghost'}
                      onClick={() => void toggle(deck.id, deck.name, deck.itemKeys)}
                    >
                      {included ? '已在牌組' : '加入'}
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </Dialog>
  );
}
