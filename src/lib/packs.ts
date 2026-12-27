import { LEARNED_DAYS } from './srs';
import type { Pack, Progress } from './types';

/** The share of a pack's questions that must be learned for it to be mastered, in percent. */
export const MASTERED_PERCENT = 90;

/** How far one user is through a pack, in questions. `started` includes the learned ones. */
export interface PackProgress { started: number; learned: number; toMaster: number; mastered: boolean }

/** Progress in each pack, keyed by pack id. `deckOf` names the deck of each reviewed question. It counts every reviewed question, including ones saved singly or in a pack no longer studied. */
export function packProgress(packs: Pack[], progress: Progress[], deckOf: Map<string, string>): Map<string, PackProgress> {
  const sums = new Map(packs.map((p) => [p.id, { started: 0, learned: 0 }]));
  for (const p of progress) {
    const s = sums.get(deckOf.get(p.card_id) ?? '');
    if (!s) continue;
    s.started += 1;
    if (p.interval >= LEARNED_DAYS) s.learned += 1;
  }
  return new Map(packs.map((p) => {
    const s = sums.get(p.id)!;
    const toMaster = Math.max(0, Math.ceil((p.questions * MASTERED_PERCENT) / 100) - s.learned);
    return [p.id, { ...s, toMaster, mastered: p.questions > 0 && toMaster === 0 }];
  }));
}
