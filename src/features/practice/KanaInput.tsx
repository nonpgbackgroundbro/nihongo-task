import { useEffect, useRef, useState } from 'react';
import * as wanakana from 'wanakana';

/** 羅馬字即時轉假名的輸入框；IME 組字中不會被干擾（由 wanakana.bind 處理）。 */
export function KanaInput({
  value,
  onChange,
  onSubmit,
  disabled,
  label,
  autoFocus,
  ignoreComposition = true,
}: {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  disabled?: boolean;
  label: string;
  autoFocus?: boolean;
  ignoreComposition?: boolean;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [composing, setComposing] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    wanakana.bind(element, { IMEMode: 'toHiragana' });
    return () => wanakana.unbind(element);
  }, []);

  useEffect(() => {
    if (autoFocus) ref.current?.focus();
  }, [autoFocus]);

  return (
    <input
      ref={ref}
      type="text"
      inputMode="text"
      lang="ja"
      className="jp min-h-14 w-full rounded-xl border border-line bg-surface px-4 text-2xl"
      value={value}
      disabled={disabled}
      aria-label={label}
      onChange={(event) => onChange(event.target.value)}
      onCompositionStart={() => setComposing(true)}
      onCompositionEnd={() => setComposing(false)}
      onKeyDown={(event) => {
        if (event.key !== 'Enter') return;
        if (composing && ignoreComposition) return;
        event.preventDefault();
        onSubmit();
      }}
      autoCapitalize="off"
      autoComplete="off"
      autoCorrect="off"
      spellCheck={false}
      placeholder="在這裡輸入"
    />
  );
}
