import { describe, expect, it } from 'vitest';
import { hintFor, secondsFor } from './Play';

describe('hintFor', () => {
  it('keeps the first letter of each word', () => expect(hintFor('Snare Drum')).toBe('S____  D___'));
  it('keeps punctuation and accents count as letters', () => expect(hintFor("Côte d'Ivoire")).toBe("C___  d'______"));
  it('hides every digit of a number', () => expect(hintFor('1969')).toBe('____'));
});

describe('secondsFor', () => {
  const short = { question: 'What is the capital of Italy?', answer: 'Rome', image: null };
  const long = { question: 'x'.repeat(210), answer: 'Ilya Repin', image: null };
  it('is zero when the timer is off', () => expect(secondsFor(short, 'off')).toBe(0));
  it('gives a short question about the base time', () => { expect(secondsFor(short, 'fast')).toBe(13); expect(secondsFor(short, 'relaxed')).toBe(23); });
  it('gives a long question more time to read', () => expect(secondsFor(long, 'fast')).toBe(27));
  it('adds a little for a picture', () => expect(secondsFor({ ...short, image: 'flag:it' }, 'fast')).toBe(15));
});
