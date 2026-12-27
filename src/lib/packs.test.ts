import { describe, expect, it } from 'vitest';
import { packProgress } from './packs';
import type { Pack, Progress } from './types';

const pack = (id: string, questions: number): Pack => ({ id, title: id, subject: 'geography', questions });
/** Reviewed questions whose ids start with their deck's name; `deck` is null for a question no deck is known for. */
const reviewed = (deck: string | null, interval: number, count = 1): Progress[] =>
  Array.from({ length: count }, (_, i) => ({ card_id: `${deck}-${interval}-${i}`, due: 0, interval, ease: 2.5, reps: 1, lapses: 0, last: 0, first_seen: 0 }));

const progressIn = (packs: Pack[], progress: Progress[]) =>
  packProgress(packs, progress, new Map(progress.filter((p) => !p.card_id.startsWith('null')).map((p) => [p.card_id, p.card_id.split('-')[0]])));

describe('packProgress', () => {
  it('counts a question as learned once its reviews are 30 days apart', () => {
    const p = progressIn([pack('flags', 195)], [...reviewed('flags', 0), ...reviewed('flags', 29), ...reviewed('flags', 30), ...reviewed('flags', 200)]);
    expect(p.get('flags')).toEqual({ started: 4, learned: 2, toMaster: 174, mastered: false });
  });

  it('masters a pack at 90% learned, rounded up to a whole question', () => {
    expect(progressIn([pack('p', 50)], reviewed('p', 30, 44)).get('p')).toMatchObject({ toMaster: 1, mastered: false });
    expect(progressIn([pack('p', 50)], reviewed('p', 30, 45)).get('p')).toMatchObject({ toMaster: 0, mastered: true });
    expect(progressIn([pack('p', 23)], reviewed('p', 30, 20)).get('p')).toMatchObject({ toMaster: 1, mastered: false });
  });

  it('takes mastery back when learned questions are forgotten or the pack grows', () => {
    expect(progressIn([pack('p', 10)], [...reviewed('p', 30, 8), ...reviewed('p', 0, 2)]).get('p')?.mastered).toBe(false);
    expect(progressIn([pack('p', 11)], reviewed('p', 30, 9)).get('p')?.mastered).toBe(false);
  });

  it('keeps packs apart and ignores questions outside every pack', () => {
    const p = progressIn([pack('a', 10), pack('b', 10), pack('empty', 0)], [...reviewed('a', 40, 3), ...reviewed('own deck', 40), ...reviewed(null, 40)]);
    expect(p.get('a')).toMatchObject({ started: 3, learned: 3 });
    expect(p.get('b')).toMatchObject({ started: 0, learned: 0 });
    expect(p.get('empty')?.mastered).toBe(false);
  });
});
