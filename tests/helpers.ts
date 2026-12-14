import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CounterItem, Word } from '../src/domain/types';

export const ROOT = join(import.meta.dirname, '..');

export function loadWords(): Word[] {
  return JSON.parse(readFileSync(join(ROOT, 'public/data/words.json'), 'utf8')) as Word[];
}

export function loadCounters(): CounterItem[] {
  return JSON.parse(readFileSync(join(ROOT, 'public/data/counters.json'), 'utf8')) as CounterItem[];
}

export const words = loadWords();
export const counters = loadCounters();

/** 測試資料必須是真實資料集，數量不對就代表資料管線壞了。 */
if (words.length !== 1119) throw new Error(`expected 1119 words, got ${words.length}`);
if (counters.length !== 224) throw new Error(`expected 224 counters, got ${counters.length}`);
