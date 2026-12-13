import type { PlayStat, RoundAnswer, RoundSummary } from './types';

export interface SubjectScore { subject: string; answered: number; correct: number; percent: number }

/** Lifetime answers per subject, most answered first. */
export function bySubject(stats: PlayStat[]): SubjectScore[] {
  const sums = new Map<string, { answered: number; correct: number }>();
  for (const s of stats) {
    const t = sums.get(s.subject) ?? { answered: 0, correct: 0 };
    t.answered += s.answered;
    t.correct += s.correct;
    sums.set(s.subject, t);
  }
  return [...sums].map(([subject, t]) => ({ subject, ...t, percent: Math.round((t.correct / t.answered) * 100) }))
    .sort((a, b) => b.answered - a.answered || a.subject.localeCompare(b.subject));
}

/** Fewer answers than this in a subject says too little to call it weak. */
export const ENOUGH_ANSWERS = 10;

/**
 * Up to three subjects worth practising: the lowest scores among subjects with enough answers to
 * judge, and only those below 80%, since a subject at 90% is not a weakness for being the lowest.
 */
export function focusSubjects(scores: SubjectScore[]): SubjectScore[] {
  return scores.filter((s) => s.answered >= ENOUGH_ANSWERS && s.percent < 80)
    .sort((a, b) => a.percent - b.percent || b.answered - a.answered).slice(0, 3);
}

/** The first round of the question set a round belongs to. */
export const rootOf = (r: Pick<RoundSummary, 'id' | 'replay_of'>) => r.replay_of ?? r.id;

/** The most recent finished earlier attempt at the same question set, if there is one. */
export function previousAttempt(history: RoundSummary[], current: RoundSummary): RoundSummary | null {
  const root = rootOf(current);
  return history.filter((r) => r.id !== current.id && rootOf(r) === root && r.answered === r.questions && r.created_at <= current.created_at)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))[0] ?? null;
}

/** How many questions flipped between two attempts at the same set, matched by card. */
export function compareAttempts(before: RoundAnswer[], after: RoundAnswer[]): { better: number; worse: number } {
  const was = new Map(before.filter((a) => a.card_id).map((a) => [a.card_id, a.result]));
  let better = 0;
  let worse = 0;
  for (const a of after) {
    const prev = was.get(a.card_id);
    if (prev === 'wrong' && a.result === 'right') better += 1;
    if (prev === 'right' && a.result === 'wrong') worse += 1;
  }
  return { better, worse };
}
