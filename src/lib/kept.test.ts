import { beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetQuestions, waitingQuestions } from './kept';

const saved = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => saved.get(k) ?? null,
  setItem: (k: string, v: string) => void saved.set(k, v),
  removeItem: (k: string) => void saved.delete(k),
});
const save = (value: unknown) => saved.set('retrivia.kept', JSON.stringify(value));
const DAY = 86_400_000;

describe('questions waiting for a sign-in', () => {
  beforeEach(() => saved.clear());

  it('reads the list a quiz saved', () => {
    save({ at: 1000, keys: ['flag:td', 'What is the capital of Australia?'] });
    expect(waitingQuestions(1000 + 6 * DAY)).toEqual(['flag:td', 'What is the capital of Australia?']);
  });

  it('drops a list after a week', () => {
    save({ at: 1000, keys: ['flag:td'] });
    expect(waitingQuestions(1000 + 7 * DAY)).toEqual([]);
    expect(saved.size).toBe(0);
  });

  it('is empty when nothing was saved, or something else was', () => {
    expect(waitingQuestions()).toEqual([]);
    for (const value of ['x', { at: 1 }, { at: Date.now(), keys: 'x' }, { at: Date.now(), keys: [1, null] }]) {
      save(value);
      expect(waitingQuestions()).toEqual([]);
    }
    saved.set('retrivia.kept', '{');
    expect(waitingQuestions()).toEqual([]);
  });

  it('forgets', () => {
    save({ at: Date.now(), keys: ['flag:td'] });
    forgetQuestions();
    expect(waitingQuestions()).toEqual([]);
  });
});
