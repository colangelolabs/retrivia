import { describe, expect, it } from 'vitest';
import { DAY, buildQueue, dayKey, formatInterval, newProgress, schedule, startOfDay, streakOf } from './srs';
import type { Card } from './types';

const now = new Date(2026, 11, 12, 11, 0).getTime();
const card = (id: string, created = '2026-12-01T00:00:00Z'): Card => ({ id, deck_id: 'd', question: 'q', answer: 'a', note: '', alternatives: [], subject: 'general', difficulty: 2, image: null, source: 'user', license: '', distractors: [], created_at: created });

describe('schedule', () => {
  it('spaces a card further apart each time it is recalled', () => {
    let p = newProgress(card('c'), now);
    const intervals: number[] = [];
    let t = now;
    for (let i = 0; i < 6; i++) {
      p = schedule(p, 2, t);
      intervals.push(p.interval);
      t = p.due + 3_600_000;
    }
    expect(intervals).toEqual([1, 6, 15, 38, 95, 238]);
  });

  it('brings a forgotten card back in ten minutes and restarts it', () => {
    const learned = { ...newProgress(card('c'), now), interval: 40, reps: 5 };
    const p = schedule(learned, 0, now);
    expect(p.due).toBe(now + 10 * 60_000);
    expect(p.interval).toBe(0);
    expect(p.reps).toBe(0);
    expect(p.lapses).toBe(1);
    expect(p.ease).toBe(2.3);
    expect(formatInterval(p, now)).toBe('10 min');
  });

  it('makes day-based reviews due at the start of the day', () => {
    const p = schedule(newProgress(card('c'), now), 3, now);
    expect(p.interval).toBe(4);
    expect(p.due).toBe(startOfDay(now) + 4 * DAY);
  });

  it('never lets ease fall below 1.3', () => {
    let p = newProgress(card('c'), now);
    for (let i = 0; i < 20; i++) p = schedule(p, 0, now);
    expect(p.ease).toBe(1.3);
  });
});

describe('streakOf', () => {
  it('counts back from today, or from yesterday if today has no reviews yet', () => {
    expect(streakOf({ [dayKey(now)]: 2, [dayKey(now - DAY)]: 1, [dayKey(now - 3 * DAY)]: 4 }, now)).toBe(2);
    expect(streakOf({ [dayKey(now - DAY)]: 1, [dayKey(now - 2 * DAY)]: 1 }, now)).toBe(2);
    expect(streakOf({}, now)).toBe(0);
  });
});

describe('buildQueue', () => {
  it('puts due cards first and caps new cards per day', () => {
    const cards = [card('due'), card('later'), ...Array.from({ length: 30 }, (_, i) => card(`n${i}`, `2026-12-02T00:00:${String(i).padStart(2, '0')}Z`))];
    const progress = {
      due: { ...newProgress(card('due'), now - 5 * DAY), due: now - 1000 },
      later: { ...newProgress(card('later'), now - 5 * DAY), due: now + DAY },
    };
    const { queue, waitingNew } = buildQueue(cards, progress, now, 20);
    expect(queue[0].id).toBe('due');
    expect(queue).toHaveLength(21);
    expect(queue.some((c) => c.id === 'later')).toBe(false);
    expect(waitingNew).toBe(10);
  });

  it('counts cards already introduced today against the limit', () => {
    const cards = [card('a'), card('b'), card('c')];
    const progress = { a: { ...newProgress(card('a'), now - 60_000), due: now + DAY } };
    const { queue, waitingNew } = buildQueue(cards, progress, now, 2);
    expect(queue.map((c) => c.id)).toEqual(['b']);
    expect(waitingNew).toBe(1);
  });
});
