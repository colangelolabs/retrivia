import { describe, expect, it } from 'vitest';
import { bySubject, compareAttempts, focusSubjects, previousAttempt } from './playStats';
import type { RoundAnswer, RoundSummary } from './types';

const stat = (subject: string, difficulty: number, answered: number, correct: number) => ({ subject, difficulty, answered, correct });
const answer = (card_id: string, result: 'right' | 'wrong'): RoundAnswer => ({ position: 0, card_id, result, given: '', helped: false, timed_out: false });
const round = (id: string, created_at: string, replay_of: string | null, answered = 10): RoundSummary =>
  ({ id, created_at, replay_of, timer: 'off', subjects: [], difficulties: [], questions: 10, answered, correct: 5 });

describe('bySubject', () => {
  it('adds difficulties together and puts the most answered first', () => {
    expect(bySubject([stat('math', 1, 4, 4), stat('math', 3, 6, 1), stat('arts', 2, 20, 15)])).toEqual([
      { subject: 'arts', answered: 20, correct: 15, percent: 75 },
      { subject: 'math', answered: 10, correct: 5, percent: 50 },
    ]);
  });
});

describe('focusSubjects', () => {
  const scores = bySubject([stat('math', 1, 10, 5), stat('arts', 1, 30, 15), stat('music', 1, 9, 0), stat('history', 1, 40, 36), stat('sports', 1, 12, 9), stat('games', 1, 12, 8)]);
  it('picks the three weakest, ignoring thin and strong subjects', () => {
    expect(focusSubjects(scores).map((s) => s.subject)).toEqual(['arts', 'math', 'games']);
  });
  it('suggests nothing when every judged subject is strong', () => {
    expect(focusSubjects(bySubject([stat('history', 1, 40, 36)]))).toEqual([]);
  });
});

describe('previousAttempt', () => {
  const first = round('a', '2026-12-01T10:00:00Z', null);
  const second = round('b', '2026-12-02T10:00:00Z', 'a');
  const third = round('c', '2026-12-03T10:00:00Z', 'a');
  const unfinished = round('d', '2026-12-02T12:00:00Z', 'a', 3);
  const other = round('z', '2026-12-02T11:00:00Z', null);
  it('finds the latest finished earlier attempt at the same set', () => {
    expect(previousAttempt([third, unfinished, other, second, first], third)?.id).toBe('b');
    expect(previousAttempt([third, second, first], second)?.id).toBe('a');
  });
  it('finds nothing for a first attempt', () => expect(previousAttempt([third, second, first, other], first)).toBeNull());
});

describe('compareAttempts', () => {
  it('counts questions that flipped each way', () => {
    const before = [answer('1', 'wrong'), answer('2', 'right'), answer('3', 'wrong'), answer('4', 'right')];
    const after = [answer('1', 'right'), answer('2', 'wrong'), answer('3', 'wrong'), answer('4', 'right'), answer('5', 'right')];
    expect(compareAttempts(before, after)).toEqual({ better: 1, worse: 1 });
  });
});
