import { describe, expect, it } from 'vitest';
import { counters, words } from './helpers';
import { newCardState } from '../src/domain/srs';
import { buildStudyQuestion, needsQuiz, studyModeFor } from '../src/domain/studyQuestion';
import type { CardState } from '../src/domain/card';

const now = new Date('2026-12-16T09:00:00+09:00');

function card(overrides: Partial<CardState> = {}): CardState {
  return { ...newCardState('word', 'L03-0006', 'jp2zh', now), ...overrides };
}

describe('needsQuiz：新卡與忘記過的卡才需要作答', () => {
  it('新卡需要作答', () => {
    expect(needsQuiz(card({ state: 'new' }))).toBe(true);
  });

  it('第一次複習的學習中卡片不需要作答', () => {
    expect(needsQuiz(card({ state: 'learning', lapses: 0 }))).toBe(false);
  });

  it('忘記過（lapses > 0）的卡需要作答', () => {
    expect(needsQuiz(card({ state: 'review', lapses: 2 }))).toBe(true);
  });
});

describe('studyModeFor：依方向決定題型', () => {
  it('單字日→中', () => {
    expect(studyModeFor(card({ direction: 'jp2zh' }))).toBe('jp2zh');
  });
  it('單字中→日', () => {
    expect(studyModeFor(card({ direction: 'zh2jp' }))).toBe('zh2jp');
  });
  it('單字聽音', () => {
    expect(studyModeFor(card({ direction: 'listen' }))).toBe('listen');
  });
  it('量詞讀音', () => {
    expect(studyModeFor(card({ itemType: 'counter', itemId: counters[0]!.id, direction: 'read' }))).toBe(
      'counter-read',
    );
  });
});

describe('buildStudyQuestion：單一卡片出題', () => {
  const dataset = { words, counters };

  it('日→中：4 個互不重複選項、正解是該字中文', () => {
    for (const word of words.slice(0, 60)) {
      const target = card({ itemId: word.id, direction: 'jp2zh' });
      const question = buildStudyQuestion(dataset, target, `seed-${word.id}`);
      if (!question) continue;
      expect(question.options).toHaveLength(4);
      expect(new Set(question.options).size).toBe(4);
      expect(question.options![question.answerIndex!]).toBe(word.zh);
    }
  });

  it('中→日：正解是該字日文', () => {
    for (const word of words.slice(0, 60)) {
      const target = card({ itemId: word.id, direction: 'zh2jp' });
      const question = buildStudyQuestion(dataset, target, `seed-${word.id}`);
      if (!question) continue;
      expect(question.options).toHaveLength(4);
      expect(question.options![question.answerIndex!]).toBe(word.jp);
    }
  });

  it('干擾項不包含同形異義或同義群組的成員', () => {
    const failures: string[] = [];
    for (const word of words) {
      if (!word.homographGroup && !word.synonymGroup) continue;
      const question = buildStudyQuestion(dataset, card({ itemId: word.id }), `seed-${word.id}`);
      if (!question) continue;
      const answer = question.options![question.answerIndex!];
      for (const member of words) {
        if (member.id === word.id) continue;
        const sameGroup =
          (word.homographGroup && member.homographGroup === word.homographGroup) ||
          (word.synonymGroup && member.synonymGroup === word.synonymGroup);
        if (!sameGroup) continue;
        const optionTexts = question.options!.filter((_, index) => index !== question.answerIndex);
        if (optionTexts.includes(member.zh) && member.zh !== answer) {
          failures.push(`${word.id} 的選項含同群組 ${member.id}（${member.zh}）`);
        }
      }
    }
    expect(failures.slice(0, 5)).toEqual([]);
  });

  it('量詞卡只會考指定的那一筆', () => {
    for (const counter of counters.slice(0, 20)) {
      const question = buildStudyQuestion(
        dataset,
        card({ itemType: 'counter', itemId: counter.id, direction: 'read' }),
        `seed-${counter.id}`,
      );
      if (!question) continue;
      expect(question.itemId).toBe(counter.id);
      expect(question.options![question.answerIndex!]).toBe(counter.reading);
    }
  });

  it('boundForm 的聽音卡無法出題時回傳 null（退回單純翻面）', () => {
    const bound = words.find((word) => word.boundForm);
    expect(bound).toBeTruthy();
    const question = buildStudyQuestion(
      dataset,
      card({ itemId: bound!.id, direction: 'listen' }),
      'seed-bound',
    );
    expect(question).toBeNull();
  });
});
