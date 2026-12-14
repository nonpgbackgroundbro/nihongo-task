import { useCallback, useEffect, useRef, useState } from 'react';
import * as wanakana from 'wanakana';

/**
 * 羅馬字即時轉假名的輸入框。
 *
 * wanakana 會直接改寫 input.value 而不再發出 input 事件，若元件是受控的，
 * React 之後重繪時會把舊值寫回 DOM。因此這裡：
 * 1. 在 wanakana 之後再掛一個 input 監聽（同一個事件、後掛者後執行），讀取轉換後的 DOM 值回傳給父層。
 * 2. 送出時直接讀取 DOM 值，確保送出內容與使用者看到的一致。
 * 3. 使用系統日文輸入法組字期間（composition）不會被轉換。
 */
export function KanaInput({
  value,
  onChange,
  onSubmit,
  disabled,
  label,
  autoFocus,
}: {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (value: string) => void;
  disabled?: boolean;
  label: string;
  autoFocus?: boolean;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const [composing, setComposing] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    wanakana.bind(element, { IMEMode: 'toHiragana' });
    const sync = () => onChangeRef.current(element.value);
    element.addEventListener('input', sync);
    return () => {
      element.removeEventListener('input', sync);
      wanakana.unbind(element);
    };
  }, []);

  // 父層主動清空（換題）時同步 DOM
  useEffect(() => {
    const element = ref.current;
    if (element && element.value !== value) element.value = value;
  }, [value]);

  useEffect(() => {
    if (autoFocus) ref.current?.focus();
  }, [autoFocus]);

  const submit = useCallback(() => {
    const element = ref.current;
    const current = element ? element.value : value;
    if (element && current !== value) onChangeRef.current(current);
    onSubmit(current);
  }, [onSubmit, value]);

  return (
    <input
      ref={ref}
      type="text"
      inputMode="text"
      lang="ja"
      className="jp min-h-14 w-full rounded-xl border border-line bg-surface px-4 text-2xl"
      defaultValue={value}
      disabled={disabled}
      aria-label={label}
      onChange={(event) => onChange(event.target.value)}
      onCompositionStart={() => setComposing(true)}
      onCompositionEnd={(event) => {
        setComposing(false);
        onChangeRef.current(event.currentTarget.value);
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Enter') return;
        if (composing) return;
        event.preventDefault();
        submit();
      }}
      autoCapitalize="off"
      autoComplete="off"
      autoCorrect="off"
      spellCheck={false}
      placeholder="在這裡輸入"
    />
  );
}
