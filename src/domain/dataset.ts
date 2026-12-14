import type { CounterItem, DataMeta, Word } from './types';

export interface Dataset {
  words: Word[];
  counters: CounterItem[];
  meta: DataMeta | null;
  wordsById: Map<string, Word>;
  countersById: Map<string, CounterItem>;
  wordsByLesson: Map<number, Word[]>;
  homographMembers: Map<string, Word[]>;
  synonymMembers: Map<string, Word[]>;
  counterCategories: string[];
}

export function buildDataset(words: Word[], counters: CounterItem[], meta: DataMeta | null): Dataset {
  const wordsById = new Map(words.map((word) => [word.id, word]));
  const countersById = new Map(counters.map((counter) => [counter.id, counter]));
  const wordsByLesson = new Map<number, Word[]>();
  for (const word of words) {
    const list = wordsByLesson.get(word.lesson) ?? [];
    list.push(word);
    wordsByLesson.set(word.lesson, list);
  }
  const homographMembers = new Map<string, Word[]>();
  const synonymMembers = new Map<string, Word[]>();
  for (const word of words) {
    if (word.homographGroup) {
      const list = homographMembers.get(word.homographGroup) ?? [];
      list.push(word);
      homographMembers.set(word.homographGroup, list);
    }
    if (word.synonymGroup) {
      const list = synonymMembers.get(word.synonymGroup) ?? [];
      list.push(word);
      synonymMembers.set(word.synonymGroup, list);
    }
  }
  const counterCategories = [...new Set(counters.map((counter) => counter.cat))];
  return {
    words,
    counters,
    meta,
    wordsById,
    countersById,
    wordsByLesson,
    homographMembers,
    synonymMembers,
    counterCategories,
  };
}
