import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useStore } from '../../app/store';
import {
  buildSynonymIndex,
  generateQuiz,
  gradeChoice,
  modeErrorType,
  type Question,
  type QuizMode,
  type QuizScope,
} from '../../domain/quiz';
import { buildAttemptStats } from '../../domain/weights';
import { matchReadingInput, matchWordInput, acceptedForms } from '../../domain/normalize';
import { recordAttempt } from '../../db/repository';
import { getStudyDay } from '../../domain/studyDay';
import { LEECH_LAPSES } from '../../domain/constants';

export interface AnswerFeedback {
  correct: boolean;
  selected: string;
  syncedSynonym: string | null;
}

export interface PracticeSummary {
  total: number;
  correct: number;
  accuracy: number;
  wrong: Question[];
}

export type ScopeKind = 'all' | 'lessons' | 'lesson' | 'favorites' | 'wrongbook' | 'leech' | 'deck' | 'counterCat';

export function usePracticeSession() {
  const [params] = useSearchParams();
  const { dataset, settings, attempts, stars, wrongbook, decks, cards, refresh } = useStore();
  const mode = (params.get('mode') ?? 'jp2zh') as QuizMode;
  const countParam = params.get('count') ?? '10';
  const count = countParam === 'inf' ? Number.POSITIVE_INFINITY : Number(countParam);
  const scopeKind = (params.get('scope') ?? 'all') as ScopeKind;
  const scopeValue = params.get('value');
  const seed = params.get('seed') ?? `${mode}-${scopeKind}-${scopeValue ?? ''}-${getStudyDay(new Date())}`;

  const scope = useMemo<QuizScope>(() => {
    const lessonMin = params.get('lessonMin');
    const lessonMax = params.get('lessonMax');
    if (scopeKind === 'lessons') {
      return {
        lessons: [Number(lessonMin ?? settings.lessonMin), Number(lessonMax ?? settings.lessonMax)],
        wordIds: null,
        counterCats: null,
      };
    }
    if (scopeKind === 'lesson') {
      const lesson = Number(scopeValue ?? 1);
      return { lessons: [lesson, lesson], wordIds: null, counterCats: null };
    }
    if (scopeKind === 'favorites') {
      return {
        lessons: null,
        wordIds: [...stars].filter((key) => key.startsWith('word:')).map((key) => key.split(':')[1]!),
        counterCats: null,
      };
    }
    if (scopeKind === 'wrongbook') {
      return {
        lessons: null,
        wordIds: wrongbook.filter((row) => row.itemType === 'word').map((row) => row.itemId),
        counterCats: null,
      };
    }
    if (scopeKind === 'leech') {
      const byItem = new Map<string, number>();
      for (const card of cards) {
        byItem.set(card.itemId, Math.max(byItem.get(card.itemId) ?? 0, card.lapses));
      }
      return {
        lessons: null,
        wordIds: [...byItem.entries()].filter(([, lapses]) => lapses >= LEECH_LAPSES).map(([id]) => id),
        counterCats: null,
      };
    }
    if (scopeKind === 'deck') {
      const deck = decks.find((entry) => entry.id === scopeValue);
      return {
        lessons: null,
        wordIds: (deck?.itemKeys ?? []).filter((key) => key.startsWith('word:')).map((key) => key.split(':')[1]!),
        counterCats: null,
      };
    }
    if (scopeKind === 'counterCat') {
      return { lessons: null, wordIds: null, counterCats: scopeValue ? [scopeValue] : null };
    }
    return { lessons: [1, 18], wordIds: null, counterCats: null };
  }, [params, scopeKind, scopeValue, settings.lessonMin, settings.lessonMax, stars, wrongbook, decks, cards]);

  const stats = useMemo(() => buildAttemptStats(attempts), [attempts]);

  // 題目只在「請求參數」變動時重新產生；作答造成的 stats 變動不應重置進行中的一輪。
  const scopeRef = useRef(scope);
  scopeRef.current = scope;
  const statsRef = useRef(stats);
  statsRef.current = stats;
  const requestKey = `${mode}|${String(count)}|${JSON.stringify(scope)}|${seed}`;

  const generated = useMemo(
    () =>
      generateQuiz(dataset, {
        mode,
        count,
        scope: scopeRef.current,
        seed,
        stats: statsRef.current,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [requestKey, dataset],
  );

  const [overrideQuestions, setOverrideQuestions] = useState<Question[] | null>(null);
  const [index, setIndex] = useState(0);
  const [feedback, setFeedback] = useState<AnswerFeedback | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [wrong, setWrong] = useState<Question[]>([]);
  const synonymIndex = useMemo(() => buildSynonymIndex(dataset.words), [dataset.words]);

  useEffect(() => {
    setOverrideQuestions(null);
    setIndex(0);
    setFeedback(null);
    setCorrectCount(0);
    setWrong([]);
  }, [generated]);

  const questions = overrideQuestions ?? generated;
  const current = index < questions.length ? questions[index]! : null;

  const finishAnswer = useCallback(
    async (correct: boolean, selected: string, synonymNote: string | null = null) => {
      const question = current;
      if (!question) return;
      const now = new Date();
      await recordAttempt({
        itemType: question.itemType,
        itemId: question.itemId,
        mode: question.mode,
        correct,
        now,
        errorType: modeErrorType(question.mode),
        fromWrongbook: scopeKind === 'wrongbook',
      });
      if (correct) setCorrectCount((value) => value + 1);
      else setWrong((value) => [...value, question]);
      setFeedback({ correct, selected, syncedSynonym: synonymNote });
      await refresh();
    },
    [current, refresh, scopeKind],
  );

  const submitChoice = useCallback(
    async (optionIndex: number) => {
      if (!current || feedback) return;
      const correct = gradeChoice(current, optionIndex);
      await finishAnswer(correct, current.options?.[optionIndex] ?? '');
    },
    [current, feedback, finishAnswer],
  );

  const submitInput = useCallback(
    async (value: string) => {
      if (!current || feedback) return;
      const word = current.itemType === 'word' ? dataset.wordsById.get(current.itemId) : undefined;
      let correct = false;
      let usedSynonym = false;
      if (current.mode === 'dictation') {
        const result = matchReadingInput(value, current.answer);
        correct = result.correct;
      } else if (word) {
        const synonyms = word.synonymGroup
          ? (synonymIndex.get(word.synonymGroup) ?? []).filter((entry) => entry.id !== word.id)
          : [];
        const matched = matchWordInput(value, word, synonyms);
        correct = matched.correct;
        usedSynonym = matched.usedSynonym;
      } else {
        correct = acceptedForms(current.answer).includes(value.trim());
      }
      await finishAnswer(correct, value, usedSynonym ? (current.note ?? null) : null);
    },
    [current, dataset.wordsById, feedback, finishAnswer, synonymIndex],
  );

  const next = useCallback(() => {
    setFeedback(null);
    setIndex((value) => value + 1);
  }, []);

  const restart = useCallback(
    (override?: Question[]) => {
      setOverrideQuestions(
        override ??
          generateQuiz(dataset, {
            mode,
            count,
            scope,
            seed: `${seed}-${Date.now()}`,
            stats,
          }),
      );
      setIndex(0);
      setFeedback(null);
      setCorrectCount(0);
      setWrong([]);
    },
    [count, dataset, mode, scope, seed, stats],
  );

  const redoWrong = useCallback(() => {
    if (wrong.length === 0) return;
    setOverrideQuestions(wrong);
    setIndex(0);
    setFeedback(null);
    setCorrectCount(0);
    setWrong([]);
  }, [wrong]);

  const summary: PracticeSummary | null =
    questions.length > 0 && index >= questions.length
      ? {
          total: questions.length,
          correct: correctCount,
          accuracy: questions.length === 0 ? 0 : Math.round((correctCount / questions.length) * 100),
          wrong,
        }
      : null;

  return {
    mode,
    questions,
    current,
    index,
    feedback,
    summary,
    correctCount,
    scopeKind,
    submitChoice,
    submitInput,
    next,
    restart,
    redoWrong,
  };
}
