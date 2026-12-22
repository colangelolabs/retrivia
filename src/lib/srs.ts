import type { Card, Progress } from './types';

export const DAY = 86_400_000;
export const NEW_PER_DAY = 20;
/** A card whose reviews are at least this many days apart counts as learned. */
export const LEARNED_DAYS = 30;
/** 0 forgot, 1 hard, 2 got it, 3 easy */
export type Grade = 0 | 1 | 2 | 3;
export const GRADE_NAMES = ['Forgot', 'Hard', 'Got it', 'Easy'] as const;
export const STAGES = ['New', 'Days apart', 'Weeks apart', 'Months apart', 'Half a year or more'] as const;

export function startOfDay(t: number): number {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function dayKey(t: number): string {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function newProgress(card: Pick<Card, 'id' | 'deck_id'>, now: number): Progress {
  return { card_id: card.id, deck_id: card.deck_id, due: now, interval: 0, ease: 2.5, reps: 0, lapses: 0, last: null, first_seen: now };
}

/** A simplified SM-2: intervals grow by the card's ease; a miss sends it back to the start. */
export function schedule(p: Progress, grade: Grade, now: number): Progress {
  let { ease, reps, interval, lapses, due } = p;
  if (grade === 0) {
    lapses += 1;
    ease = Math.max(1.3, ease - 0.2);
    reps = 0;
    interval = 0;
    due = now + 10 * 60_000;
  } else {
    if (reps === 0) interval = [0, 1, 1, 4][grade];
    else if (reps === 1) interval = [0, 3, 6, 10][grade];
    else {
      const factor = grade === 1 ? 1.2 : grade === 2 ? ease : ease * 1.3;
      interval = Math.max(interval + 1, Math.round(interval * factor));
    }
    if (grade === 1) ease = Math.max(1.3, ease - 0.15);
    if (grade === 3) ease = Math.min(3, ease + 0.15);
    reps += 1;
    due = startOfDay(now) + interval * DAY;
  }
  return { ...p, ease: Math.round(ease * 100) / 100, reps, interval, lapses, due, last: now };
}

export function formatInterval(p: Progress, now: number): string {
  if (!p.interval) return `${Math.max(1, Math.round((p.due - now) / 60_000))} min`;
  const d = p.interval;
  if (d < 30) return `${d} ${d === 1 ? 'day' : 'days'}`;
  if (d < 365) return `${Math.round(d / 30)} mo`;
  return `${Math.round(d / 36.5) / 10} yr`;
}

export function stageOf(p: Progress | undefined): number {
  const d = p?.interval ?? 0;
  return d === 0 ? 0 : d < 7 ? 1 : d < LEARNED_DAYS ? 2 : d < 180 ? 3 : 4;
}

export function streakOf(days: Record<string, number>, now: number): number {
  let n = 0;
  let t = startOfDay(now);
  if (!days[dayKey(t)]) t -= DAY;
  while (days[dayKey(t + DAY / 2)]) {
    n += 1;
    t -= DAY;
  }
  return n;
}

/**
 * What to review now: every card that is due, then new cards up to the daily limit,
 * so subscribing to a big deck does not bury you on day one.
 */
export function buildQueue(cards: Card[], progress: Record<string, Progress>, now: number, newLimit = NEW_PER_DAY) {
  const today = startOfDay(now);
  const introducedToday = Object.values(progress).filter((p) => p.first_seen >= today).length;
  const due: Card[] = [];
  const fresh: Card[] = [];
  for (const c of cards) {
    const p = progress[c.id];
    if (!p) fresh.push(c);
    else if (p.due <= now) due.push(c);
  }
  due.sort((a, b) => progress[a.id].due - progress[b.id].due);
  fresh.sort((a, b) => a.created_at.localeCompare(b.created_at));
  const room = Math.max(0, newLimit - introducedToday);
  return { queue: [...due, ...fresh.slice(0, room)], waitingNew: Math.max(0, fresh.length - room) };
}
