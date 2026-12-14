import { describe, expect, it } from 'vitest';
import { buildRuby } from '../src/ui/ruby';
import { speechTextForReading } from '../src/features/speech';
import { expandForms, katakanaToHiragana } from '../src/domain/normalize';

describe('ruby 對齊（只用於詞形）', () => {
  it('無共同字首字尾時整串加讀音', () => {
    expect(buildRuby('自己紹介', 'じこしょうかい')).toEqual([{ text: '自己紹介', ruby: 'じこしょうかい' }]);
  });

  it('保留共同字首與字尾', () => {
    expect(buildRuby('お茶', 'おちゃ')).toEqual([
      { text: 'お', ruby: null },
      { text: '茶', ruby: 'ちゃ' },
    ]);
    expect(buildRuby('食べる', 'たべる')).toEqual([
      { text: '食', ruby: 'た' },
      { text: 'べる', ruby: null },
    ]);
  });

  it('假名詞形不加 ruby', () => {
    expect(buildRuby('すみません', 'すみません')).toEqual([{ text: 'すみません', ruby: null }]);
  });

  it('接尾詞「～さん」可對齊', () => {
    expect(buildRuby('～さん', '～さん')).toEqual([{ text: '～さん', ruby: null }]);
  });
});

describe('朗讀文字', () => {
  it('移除「～」', () => {
    expect(speechTextForReading('～ばん')).toBe('ばん');
    expect(speechTextForReading('お～')).toBe('お');
    expect(speechTextForReading('じこしょうかい')).toBe('じこしょうかい');
  });
});

describe('片假名轉換', () => {
  it('片假名轉平假名並保留長音符', () => {
    expect(katakanaToHiragana('スポーツ')).toBe('すぽーつ');
    expect(katakanaToHiragana('ー')).toBe('ー');
  });

  it('括號展開不影響斜線詞形', () => {
    expect(expandForms('二十/二十歳')).toContain('二十歳');
  });
});
