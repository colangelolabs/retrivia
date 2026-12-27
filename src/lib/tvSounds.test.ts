import { describe, expect, it } from 'vitest';
import source from '../../public/tv-sounds.js?raw';

type Sound = (name: string, n: number, rate: number) => Float32Array;
const page: { tvSound?: Sound } = {};
new Function('window', source)(page);
const RATE = 44_100;
const PLAYERS = Array.from({ length: 12 }, (_, i) => i);

describe('the sounds on the TV', () => {
  const longest: Record<string, number> = { buzz: 0.5, pick: 0.4, wrong: 0.8, time: 0.9, right: 1.2, win: 3 };
  it.each(Object.keys(longest))('%s is short, starts at once, and is neither silent nor too loud', (name) => {
    for (const n of name === 'buzz' ? PLAYERS : [0]) {
      const sound = page.tvSound!(name, n, RATE);
      const peak = sound.reduce((a, b) => Math.max(a, Math.abs(b)), 0);
      expect(sound.length / RATE).toBeLessThan(longest[name]);
      expect(sound.findIndex((v) => Math.abs(v) > 0.02) / RATE).toBeLessThan(0.005);
      expect(peak).toBeGreaterThan(0.2);
      expect(peak).toBeLessThan(0.9);
      expect(Math.abs(sound[sound.length - 1])).toBeLessThan(0.01); // no click at the end
    }
  });

  it('gives each player a buzz of their own', () => {
    expect(new Set(PLAYERS.map((n) => page.tvSound!('buzz', n, RATE).slice(3000, 3100).join())).size).toBe(12);
  });
});
