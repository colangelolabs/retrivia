import { describe, expect, it } from 'vitest';
import { SONG_LIST } from './songList';
import { kindsOf, playerAddress, readLink, songQuestions } from './tunes';

const mine = { video: 'abcdefghijk', start: 5, title: 'Our song', artist: 'Us' };

describe('songs for a game', () => {
  it('lists each video once, each with a player', () => {
    expect(new Set(SONG_LIST.map((s) => s.video)).size).toBe(SONG_LIST.length);
    expect(SONG_LIST.filter((s) => !playerAddress(s) || ![1, 2, 3].includes(s.level))).toEqual([]);
  });
  const picked = (kinds: string[]) => {
    const ids = new Set(songQuestions(kinds, []).map((q) => q.clip!.video));
    return SONG_LIST.filter((s) => ids.has(s.video));
  };
  it('takes any chosen decade, of any chosen genre, and everything when none is chosen', () => {
    expect(songQuestions([], [])).toHaveLength(SONG_LIST.length);
    expect(new Set(songQuestions(['1980s'], []).map((q) => q.row))).toEqual(new Set(['1980s songs']));
    const rock = picked(['1970s', '1980s', '1990s', 'Rock']);
    expect(rock.length).toBeGreaterThan(0);
    expect(rock.filter((s) => s.genre !== 'Rock' || s.year < 1970 || s.year > 1999)).toEqual([]);
    expect(picked(['Country']).filter((s) => s.genre !== 'Country')).toEqual([]);
  });
  it('adds the host’s own songs to a choice only when asked', () => {
    expect(songQuestions(['Your songs', 'Rock'], [mine]).map((q) => q.answer)).toContain('Our song');
    expect(songQuestions(['Rock'], [mine]).map((q) => q.answer)).not.toContain('Our song');
  });
  it('can use only the host’s own songs', () => {
    expect(kindsOf([])).not.toContain('Your songs');
    expect(songQuestions(['Your songs'], [mine])).toMatchObject([{ answer: 'Our song', clip: { video: 'abcdefghijk', start: 5 } }]);
  });
  it('has one question for a video the host added that is in the list too', () => {
    const { video } = SONG_LIST[0];
    expect(songQuestions([], [{ ...mine, video }]).filter((q) => q.clip?.video === video)).toMatchObject([{ answer: 'Our song' }]);
  });
});

describe('a pasted link', () => {
  it('is read in every form YouTube and YouTube Music share', () => {
    for (const link of ['https://www.youtube.com/watch?v=abcdefghijk&list=x', 'https://music.youtube.com/watch?v=abcdefghijk&si=y', ' youtu.be/abcdefghijk?si=z ', 'https://m.youtube.com/shorts/abcdefghijk'])
      expect(readLink(link)).toEqual({ video: 'abcdefghijk', start: 0 });
    expect(readLink('https://youtu.be/abcdefghijk?t=43s')).toEqual({ video: 'abcdefghijk', start: 43 });
  });
  it('is refused when it is for anything else', () => {
    for (const link of ['', 'a song', 'https://example.com/watch?v=abcdefghijk', 'https://youtube.com.example.com/watch?v=abcdefghijk', 'https://youtu.be/abc', 'https://youtu.be/abcdefghijk/../x']) expect(readLink(link)).toBeNull();
  });
  it('cannot change the player’s address', () => {
    expect(playerAddress({ video: '../evil?x=1', start: 0 })).toBeNull();
    expect(playerAddress({ video: 'abcdefghijk', start: '9&autoplay=1' as unknown as number })).toBe('https://www.youtube.com/embed/abcdefghijk?start=0&end=10&autoplay=1&playsinline=1&rel=0');
  });
});
