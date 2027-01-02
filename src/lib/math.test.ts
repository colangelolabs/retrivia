import { describe, expect, it } from 'vitest';
import { hear } from './heard';
import { checkAnswer } from './match';
import { mathParts, plainMath } from './math';

describe('math in a card', () => {
  it('leaves text without it alone, dollars included', () => {
    expect(mathParts('It cost $5 and $10.')).toEqual(['It cost $5 and $10.']);
    expect(plainMath('x^2')).toBe('x^2');
  });
  it('reads powers, fractions, roots and signs', () => {
    expect(plainMath('Solve \\(3x - 7 = 2x + 5\\).')).toBe('Solve 3x − 7 = 2x + 5.');
    expect(plainMath('\\(2^{10} - 10^2\\)')).toBe('2^10 − 10^2');
    expect(plainMath('\\(\\frac{3}{8}\\)')).toBe('3/8');
    expect(plainMath('\\(\\sqrt{225}\\) and \\(25 \\times 12\\)')).toBe('√225 and 25 × 12');
    expect(plainMath('\\(\\log_{10} 1000\\)')).toBe('log10 1000');
    expect(mathParts('\\(x^{2}\\)')).toEqual([{ math: [{ letter: 'x' }, { sup: ['2'] }] }]);
  });
  it('lets an answer be typed plainly', () => {
    expect(checkAnswer('2x', '\\(2x\\)').kind).toBe('correct');
    expect(checkAnswer('cos x', '\\(\\cos(x)\\)').kind).toBe('correct');
    expect(checkAnswer('3', '\\(3^{2}\\)').kind).not.toBe('correct');
    expect(checkAnswer('cosine of x', '\\(\\cos(x)\\)').kind).toBe('correct');
    expect(checkAnswer('two x', '\\(2x\\)').kind).toBe('correct');
  });
  it('never drops a sign or a symbol', () => {
    const right = (typed: string, answer: string) => checkAnswer(typed, answer).kind === 'correct';
    expect(right('225', '\\(\\sqrt{225}\\)')).toBe(false);
    expect(right('sqrt(225)', '\\(\\sqrt{225}\\)')).toBe(true);
    expect(right('square root of 225', '\\(\\sqrt{225}\\)')).toBe(true);
    expect(right('3^2', '\\(\\frac{3}{2}\\)')).toBe(false);
    expect(right('3/2', '\\(\\frac{3}{2}\\)')).toBe(true);
    expect(right('3 over 2', '\\(\\frac{3}{2}\\)')).toBe(true);
    expect(right('pi', '\\(\\pi\\)')).toBe(true);
    expect(right('-cos x', '\\(\\cos(x)\\)')).toBe(false);
    expect(right('x+1/2', '\\(\\frac{x+1}{2}\\)')).toBe(false);
    expect(right('(x + 1)/2', '\\(\\frac{x+1}{2}\\)')).toBe(true);
    expect(hear('21', { text: 'What is it?', answer: '\\(\\frac{20}{1}\\)', also: [] })).toBe('wrong');
    expect(hear('I think it is two x', { text: 'What is it?', answer: '\\(2x\\)', also: [] })).toBe('right');
  });
  it('does not fall over on a command it does not know, or on a line break', () => {
    expect(plainMath('\\(\\constructor\\)')).toBe('constructor');
    expect(plainMath('\\(x +\ny\\)')).toBe('x +\ny');
  });
});
