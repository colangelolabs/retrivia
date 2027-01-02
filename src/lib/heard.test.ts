import { describe, expect, it } from 'vitest';
import { hear, hearTune } from './heard';

const q = { text: 'Who sang White Christmas?', answer: 'Bing Crosby', also: ['Harry Lillis Crosby'] };

describe('what the host is told about a spoken answer', () => {
  it('accepts the answer and its other names, however they are written', () => {
    expect(hear('bing crosby', q)).toBe('right');
    expect(hear('harry lillis crosby', q)).toBe('right');
    expect(hear('two', { text: 'How many?', answer: '2', also: [] })).toBe('right');
  });
  it('accepts a misspelling, a last name asked for with who, and words around the answer', () => {
    for (const said of ['bing crosbie', 'bing crosby,', 'Crosby', 'crosbey', 'um I think it is Bing Crosby']) expect(hear(said, q)).toBe('right');
  });
  it('accepts numbers however they are said, and what the question has already said may be left out', () => {
    expect(hear('twenty one', { text: 'How many?', answer: '21', also: [] })).toBe('right');
    expect(hear('nineteen sixty nine', { text: 'Which year?', answer: '1969', also: [] })).toBe('right');
    expect(hear('two thousand and five', { text: 'Which year?', answer: '2005', also: [] })).toBe('right');
    expect(hear('five hundred', { text: 'How far?', answer: '500', also: [] })).toBe('right');
    expect(hear('pacific', { text: 'Which ocean is the largest?', answer: 'Pacific Ocean', also: [] })).toBe('right');
    expect(hear('Filadelfia', { text: 'Which city?', answer: 'Philadelphia', also: [] })).toBe('right');
  });
  it('leaves what might be another answer to the host', () => {
    for (const [said, answer] of [['Monet', 'Manet'], ['Gambia', 'Zambia'], ['Austria', 'Australia'], ['Iran', 'Iraq'], ['Slovakia', 'Slovenia'], ['1968', '1969'], ['twenty two', '21']]) {
      expect(hear(said, { text: 'Which one?', answer, also: [] })).not.toBe('right');
    }
    expect(hear('not Bing Crosby', q)).not.toBe('right');
    for (const [said, answer] of [['New York Mets', 'New York Jets'], ['Republic of Iran', 'Republic of Iraq'], ['Call Me', 'Call Me Maybe'], ['My Life', "It's My Life"]]) {
      expect(hear(said, { text: 'Which one?', answer, also: [] })).not.toBe('right');
    }
    expect(hear('Frank Crosby', q)).not.toBe('right');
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
  it('does not take half a band name for a last name', () => {
    expect(hearTune('Radioactive Dragons', 'Radioactive', 'Imagine Dragons').artist).not.toBe('right');
  });
  it('needs neither the words in brackets nor every artist', () => {
    expect(hearTune('sweet dreams, Eurythmics', 'Sweet Dreams (Are Made of This)', 'Eurythmics')).toEqual({ song: 'right', artist: 'right' });
    expect(hearTune('Bruno Mars', 'Uptown Funk', 'Mark Ronson and Bruno Mars')).toEqual({ song: 'wrong', artist: 'right' });
  });
});
