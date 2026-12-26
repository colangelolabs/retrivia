import { describe, expect, it } from 'vitest';
import { checkAnswer, editDistance, normalize, sameWording } from './match';

const kind = (typed: string, answer: string, alts: string[] = [], q = '') => checkAnswer(typed, answer, alts, q).kind;

describe('normalize', () => {
  it('ignores case, accents, punctuation and articles', () => {
    expect(normalize('  The Beatles! ')).toBe('beatles');
    expect(normalize('Gruyère')).toBe('gruyere');
    expect(normalize("Côte d'Ivoire")).toBe('cote divoire');
    expect(normalize('Washington, D.C.')).toBe('washington dc');
  });
  it('unifies numbers and word-level shorthands', () => {
    expect(normalize('World War II')).toBe(normalize('world war two'));
    expect(normalize('Henry VIII')).toBe(normalize('Henry the Eighth'));
    expect(normalize('St. Petersburg')).toBe(normalize('Saint Petersburg'));
    expect(normalize('Mt Everest')).toBe(normalize('Mount Everest'));
    expect(normalize('5 km')).toBe(normalize('five kilometres'));
    expect(normalize('3rd')).toBe('3');
  });
});

describe('sameWording', () => {
  it('ignores case and punctuation but not emojis', () => {
    expect(sameWording('What is the capital of Peru?', 'what is capital of peru')).toBe(true);
    expect(sameWording('Name this animal: 🐴🌊', 'Name this animal: ⭐🐟')).toBe(false);
    expect(sameWording('Name this animal: ⭐️🐟', 'name this animal ⭐🐟')).toBe(true);
  });
});

describe('editDistance', () => {
  it('counts insertions, deletions, substitutions and swaps as one edit each', () => {
    expect(editDistance('mozarella', 'mozzarella', 2)).toBe(1);
    expect(editDistance('einstien', 'einstein', 2)).toBe(1);
    expect(editDistance('paris', 'lyon', 2)).toBe(3);
  });
});

describe('checkAnswer', () => {
  it('accepts exact answers however they are typed', () => {
    expect(kind('france', 'France')).toBe('correct');
    expect(kind('the beatles', 'Beatles')).toBe('correct');
    expect(kind('cats', 'Cat')).toBe('correct');
  });
  it("accepts the card's own alternatives", () => {
    const v = checkAnswer('aflaj', 'Falaj', ['Aflaj']);
    expect(v).toEqual({ kind: 'correct', via: 'alternative', matched: 'Aflaj' });
  });
  it('accepts built-in shorthands in both directions', () => {
    expect(checkAnswer('USA', 'United States')).toMatchObject({ kind: 'correct', via: 'alias' });
    expect(kind('United Kingdom', 'UK')).toBe('correct');
    expect(kind('JFK', 'John F. Kennedy')).toBe('correct');
    expect(kind('ww2', 'World War II')).toBe('correct');
    expect(kind('Einstein', 'Albert Einstein')).toBe('correct');
    expect(kind('TX', 'Texas')).toBe('correct');
  });
  it('does not accept a shorthand the question already gives away', () => {
    expect(kind('NASA', 'National Aeronautics and Space Administration', [], 'What does NASA stand for?')).toBe('wrong');
    expect(kind('Indiana', 'IN', [], 'What is the postal code for Indiana?')).toBe('wrong');
    expect(kind('NASA', 'National Aeronautics and Space Administration', [], 'Which agency ran Apollo?')).toBe('correct');
  });
  it('asks about small typos instead of rejecting them', () => {
    expect(checkAnswer('Mozarella', 'Mozzarella')).toEqual({ kind: 'close', via: 'typo', suggestion: 'Mozzarella' });
    expect(kind('Einstien', 'Albert Einstein')).toBe('close');
    expect(kind('Missisipi', 'Mississippi')).toBe('close');
  });
  it('is strict with short answers and numbers', () => {
    expect(kind('Parts', 'Paris')).toBe('close');
    expect(kind('Rime', 'Rome')).toBe('wrong');
    expect(kind('1941', '1914')).toBe('wrong');
    expect(kind('1914', '1914')).toBe('correct');
    expect(kind('about 38 minutes', '38 minutes')).toBe('wrong');
  });
  it('asks about unfinished long answers', () => {
    expect(checkAnswer('Mississ', 'Mississippi')).toEqual({ kind: 'close', via: 'prefix', suggestion: 'Mississippi' });
    expect(kind('New', 'New York')).toBe('wrong');
    expect(kind('Miss', 'Mississippi')).toBe('wrong');
  });
  it('rejects wrong and empty answers', () => {
    expect(kind('Lyon', 'Paris')).toBe('wrong');
    expect(kind('Germany', 'France')).toBe('wrong');
    expect(kind('   ', 'France')).toBe('wrong');
  });
});
