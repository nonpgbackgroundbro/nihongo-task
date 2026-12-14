import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

export interface SpeechState {
  available: boolean;
  checked: boolean;
  speak: (text: string, options?: { rate?: number }) => void;
  cancel: () => void;
}

const SpeechContext = createContext<SpeechState | null>(null);

function selectJapaneseVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const japanese = voices.filter((voice) => voice.lang?.toLowerCase().startsWith('ja'));
  if (japanese.length === 0) return null;
  const preferred = japanese.find((voice) => /kyoko|o-?ren|ja-?jp/i.test(`${voice.name} ${voice.lang}`));
  return preferred ?? japanese[0]!;
}

export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function';
}

/** 朗讀一律使用假名（reading）；移除詞形中的「～」。 */
export function speechTextForReading(reading: string): string {
  return reading.replace(/[～〜~]/g, '').trim();
}

export function SpeechProvider({ children, rate }: { children: ReactNode; rate: number }) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [checked, setChecked] = useState(false);
  const rateRef = useRef(rate);
  rateRef.current = rate;

  useEffect(() => {
    if (!isSpeechSupported()) {
      setChecked(true);
      setVoices([]);
      return;
    }
    const load = () => {
      const list = window.speechSynthesis.getVoices();
      setVoices(list);
      setChecked(true);
    };
    load();
    window.speechSynthesis.addEventListener('voiceschanged', load);
    const timer = window.setTimeout(load, 1200);
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', load);
      window.clearTimeout(timer);
    };
  }, []);

  const voice = useMemo(() => selectJapaneseVoice(voices), [voices]);
  const available = isSpeechSupported() && voice !== null;

  const cancel = useCallback(() => {
    if (!isSpeechSupported()) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      /* ignore */
    }
  }, []);

  const speak = useCallback(
    (text: string, options?: { rate?: number }) => {
      if (!isSpeechSupported() || !text.trim()) return;
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'ja-JP';
        if (voice) utterance.voice = voice;
        utterance.rate = Math.min(1, Math.max(0.6, options?.rate ?? rateRef.current));
        window.speechSynthesis.speak(utterance);
      } catch {
        /* 朗讀失敗不影響 App */
      }
    },
    [voice],
  );

  const value = useMemo<SpeechState>(() => ({ available, checked, speak, cancel }), [available, checked, speak, cancel]);
  return <SpeechContext.Provider value={value}>{children}</SpeechContext.Provider>;
}

export function useSpeech(): SpeechState {
  const value = useContext(SpeechContext);
  if (!value) return { available: false, checked: true, speak: () => undefined, cancel: () => undefined };
  return value;
}
