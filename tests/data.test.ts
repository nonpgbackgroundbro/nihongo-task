import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { classifyVerb, judgeCounterIrregular } from '../tools/build_data';

const ROOT = join(import.meta.dirname, '..');
const words = JSON.parse(readFileSync(join(ROOT, 'public/data/words.json'), 'utf8')) as {
  id: string;
  lesson: number;
  jp: string;
  reading: string;
  pos: string[];
  homographGroup: string | null;
  synonymGroup: string | null;
}[];
const counters = JSON.parse(readFileSync(join(ROOT, 'public/data/counters.json'), 'utf8')) as {
  id: string;
  cat: string;
  num: string;
  counter: string;
  reading: string;
  irregular: boolean;
}[];

describe('資料集', () => {
  it('數量與課數符合對帳基準', () => {
    expect(words).toHaveLength(1119);
    expect(counters).toHaveLength(224);
    expect(new Set(words.map((w) => w.lesson)).size).toBe(18);
    expect(new Set(counters.map((c) => c.cat)).size).toBe(16);
    expect(words.filter((w) => w.jp === w.reading)).toHaveLength(234);
  });

  it('id 穩定快照（格式、每課順序、首尾）', () => {
    const byLesson = new Map<number, string[]>();
    for (const word of words) {
      const list = byLesson.get(word.lesson) ?? [];
      list.push(word.id);
      byLesson.set(word.lesson, list);
    }
    const shape = [...byLesson.entries()].map(([lesson, ids]) => ({
      lesson,
      count: ids.length,
      first: ids[0],
      last: ids.at(-1),
    }));
    expect(shape).toMatchSnapshot();
    expect(words[0]!.id).toBe('L01-0001');
    expect(words.at(-1)!.id).toBe('L18-0052');
  });

  it('重複群組與同義群組完整', () => {
    expect(new Set(words.map((w) => w.homographGroup).filter(Boolean)).size).toBe(16);
    expect(new Set(words.map((w) => w.synonymGroup).filter(Boolean)).size).toBe(23);
  });
});

describe('驗證腳本本身', () => {
  it('npm run data:validate 成功，且報告有對帳表', () => {
    execFileSync('npx', ['tsx', 'tools/validate_data.ts'], { cwd: ROOT, encoding: 'utf8' });
    const report = readFileSync(join(ROOT, 'data/review/report.md'), 'utf8');
    expect(report).toContain('## 對帳');
    expect(report).toContain('| 單字筆數 | 1119 | 1119 | 一致 |');
    expect(report).toContain('結構錯誤：0');
  });

  it('手動修正只影響指定欄位', () => {
    const word = words.find((w) => w.id === 'L01-0048')!;
    expect(word.pos).toEqual(['感動詞']);
  });
});

describe('動詞分類', () => {
  it('三類與二類規則', () => {
    expect(classifyVerb('する', 'する')?.verbType).toBe('suru-compound');
    expect(classifyVerb('勉強する', 'べんきょうする')?.verbType).toBe('suru-compound');
    expect(classifyVerb('来る', 'くる')?.verbType).toBe('kuru-compound');
    expect(classifyVerb('作る', 'つくる')?.verbType).toBe('godan');
    expect(classifyVerb('食べる', 'たべる')?.verbType).toBe('ichidan');
    expect(classifyVerb('帰る', 'かえる')?.verbType).toBe('godan');
    expect(classifyVerb('書く', 'かく')?.verbType).toBe('godan');
  });

  it('詞形不像動詞者不給類別', () => {
    expect(classifyVerb('～ください～ください', '～ください～ください')).toBeNull();
    expect(classifyVerb('すみません', 'すみません')).toBeNull();
  });
});

describe('量詞易錯啟發式', () => {
  const judge = (cat: string, num: string, counter: string, reading: string) =>
    judgeCounterIrregular({ cat, num, counter, reading, meaning: '', sourceIndex: 0 });
  it('促音、半濁音、特殊讀法', () => {
    expect(judge('個（～個）', '一', '個', 'いっこ').irregular).toBe(true);
    expect(judge('枝、瓶', '一', '本', 'いっぽん').irregular).toBe(true);
    expect(judge('時間・日', '二日', '', 'ふつか').irregular).toBe(true);
    expect(judge('時間・日', '一日', '', 'いちにち').irregular).toBe(false);
    expect(judge('樓、層', '二', '階', 'にかい').irregular).toBe(false);
    expect(judge('數字（到萬）', '三百', '', 'さんびゃく').irregular).toBe(true);
  });
});
