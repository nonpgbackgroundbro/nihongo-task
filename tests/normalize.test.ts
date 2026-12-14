import { describe, expect, it } from 'vitest';
import {
  acceptedForms,
  expandForms,
  katakanaToHiragana,
  matchReadingInput,
  matchWordInput,
  normalizeAnswer,
} from '../src/domain/normalize';

describe('正規化', () => {
  it('NFKC、空白、片假名、波浪號、括號', () => {
    expect(normalizeAnswer('  ｶﾀｶﾅ ')).toBe('かたかな');
    expect(normalizeAnswer('カタカナ')).toBe('かたかな');
    expect(normalizeAnswer('～さん')).toBe('さん');
    expect(normalizeAnswer('あの（う）')).toBe('あのう');
    expect(normalizeAnswer('あ の う')).toBe('あのう');
    expect(katakanaToHiragana('ー')).toBe('ー');
  });

  it('全形括號內容可有可無', () => {
    const forms = acceptedForms('あの（う）');
    expect(forms).toContain('あのう');
    expect(forms).toContain('あの');
    expect(matchWordInput('あの', { jp: 'あの（う）', reading: 'あのう' }).correct).toBe(true);
    expect(matchWordInput('あのう', { jp: 'あの（う）', reading: 'あのう' }).correct).toBe(true);
    expect(matchWordInput('あのえ', { jp: 'あの（う）', reading: 'あのう' }).correct).toBe(false);
  });

  it('斜線詞形拆開各自正確', () => {
    const word = { jp: '二十/二十歳', reading: 'はたち' };
    expect(expandForms(word.jp)).toContain('二十');
    expect(expandForms(word.jp)).toContain('二十歳');
    expect(matchWordInput('二十', word).correct).toBe(true);
    expect(matchWordInput('二十歳', word).correct).toBe(true);
    expect(matchWordInput('はたち', word).correct).toBe(true);
  });

  it('聽寫比對讀音', () => {
    expect(matchReadingInput('ジコショウカイ', 'じこしょうかい').correct).toBe(true);
    expect(matchReadingInput('じこしょうかい', 'じこしょうかい').correct).toBe(true);
    expect(matchReadingInput('じこしょかい', 'じこしょうかい').correct).toBe(false);
  });

  it('同義詞群組判對並標記', () => {
    const result = matchWordInput('あける', { jp: '開ける', reading: 'あける' }, [
      { jp: '開く', reading: 'あく' },
    ]);
    expect(result.correct).toBe(true);
    expect(result.usedSynonym).toBe(false);
  });

  it('空輸入不判對', () => {
    expect(matchWordInput('   ', { jp: '食べる', reading: 'たべる' }).correct).toBe(false);
    expect(matchWordInput('（　）', { jp: '食べる', reading: 'たべる' }).correct).toBe(false);
  });
});
