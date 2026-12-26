import { describe, expect, it } from 'vitest';
import { hear, hearTune } from './heard';

const q = { text: 'Who sang White Christmas?', answer: 'Bing Crosby', also: ['Harry Lillis Crosby'] };

describe('what the host is told about a spoken answer', () => {
  it('accepts the answer and its other names, however they are written', () => {
    expect(hear('bing crosby', q)).toBe('right');
    expect(hear('harry lillis crosby', q)).toBe('right');
    expect(hear('two', { text: 'How many?', answer: '2', also: [] })).toBe('right');
  });
  it('calls a typo, a part of the answer or more than the answer close', () => {
    for (const said of ['bing crosbie', 'Crosby', 'um I think it is Bing Crosby']) expect(hear(said, q)).toBe('close');
  });
  it('calls anything else wrong, also words that were in the question', () => {
    for (const said of ['Frank Sinatra', 'white christmas', '', 'um']) expect(hear(said, q)).toBe('wrong');
    expect(hear('3', { text: 'How many?', answer: '2', also: [] })).toBe('wrong');
  });
});

describe('what the host is told about a tune', () => {
  const levitating = (said: string) => hearTune(said, 'Levitating', 'Dua Lipa');
  it('finds the song and the artist in one answer, in either order', () => {
    for (const said of ['Levitating by Dua Lipa', 'dua lipa levitating', 'um levitatin, dua lipa']) expect(levitating(said)).toEqual({ song: 'right', artist: 'right' });
  });
  it('tells one from the other', () => {
    expect(levitating('Dua Lipa')).toEqual({ song: 'wrong', artist: 'right' });
    expect(levitating('levitating by Madonna')).toEqual({ song: 'right', artist: 'wrong' });
    expect(levitating('New Rules')).toEqual({ song: 'wrong', artist: 'wrong' });
  });
  it('needs neither the words in brackets nor every artist', () => {
    expect(hearTune('sweet dreams, Eurythmics', 'Sweet Dreams (Are Made of This)', 'Eurythmics')).toEqual({ song: 'right', artist: 'right' });
    expect(hearTune('Bruno Mars', 'Uptown Funk', 'Mark Ronson and Bruno Mars')).toEqual({ song: 'wrong', artist: 'right' });
  });
});
