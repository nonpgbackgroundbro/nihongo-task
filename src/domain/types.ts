export const POS_VALUES = [
  '名詞',
  '動詞',
  'イ形容詞',
  'ナ形容詞',
  '副詞',
  '代名詞',
  '接尾詞',
  '感動詞',
  '連語',
  '接頭詞',
  '連體詞',
  '助詞',
  '接續詞',
  '慣用語',
  '助動詞',
] as const;

export type Pos = (typeof POS_VALUES)[number];

export type VerbType = 'godan' | 'ichidan' | 'suru-compound' | 'kuru-compound';

export interface Word {
  id: string;
  lesson: number;
  jp: string;
  reading: string;
  zh: string;
  pos: Pos[];
  example: string;
  exampleZh: string;
  hasExample: boolean;
  kanaOnly: boolean;
  boundForm: boolean;
  verbGroup: 1 | 2 | 3 | null;
  verbType: VerbType | null;
  verbGroupSource: 'auto' | 'override' | null;
  homographGroup: string | null;
  synonymGroup: string | null;
}

export interface CounterItem {
  id: string;
  cat: string;
  counter: string;
  meaning: string;
  num: string;
  reading: string;
  irregular: boolean;
}

export interface DataMeta {
  schemaVersion: number;
  dataVersion: string;
  source: string;
  counts: {
    words: number;
    counters: number;
    lessons: number;
    counterCategories: number;
  };
  stats: {
    posBeforeSplit: Record<string, number>;
    noExample: number;
    kanaOnly: number;
    homographGroups: number;
    synonymGroups: number;
  };
}

export type ItemType = 'word' | 'counter';
export type WordDirection = 'jp2zh' | 'zh2jp' | 'listen';
export type CounterDirection = 'read';
export type Direction = WordDirection | CounterDirection;
export type GradeValue = 1 | 2 | 3 | 4;

/** 錯題本的錯誤類型。 */
export type ErrorType = 'meaning' | 'reading' | 'listening' | 'counter';
