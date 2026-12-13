import { describe, expect, it } from 'vitest';
import { hintFor } from './Play';

describe('hintFor', () => {
  it('keeps the first letter of each word', () => expect(hintFor('Snare Drum')).toBe('S____  D___'));
  it('keeps punctuation and accents count as letters', () => expect(hintFor("Côte d'Ivoire")).toBe("C___  d'______"));
  it('hides every digit of a number', () => expect(hintFor('1969')).toBe('____'));
});
