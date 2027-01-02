import { pointsFor, type Entry, type Mark } from './game';

/** One line of the history as it is read. `points` is what changed, and `about` says which question, or more. */
export interface Line { title: string; points: number; about: string; text?: string; answer?: string }

const got = (mark: Mark) => mark !== 'wrong';
const CHANGED: Record<Mark, string> = { right: 'right', half: 'half right', wrong: 'missed' };

/** One round: a question is asked once in it, so its id finds it. */
function roundLines(log: Entry[], nameOf: (id: string, then: string) => string): Line[] {
  const shown = new Map(log.flatMap((e) => (e.kind === 'shown' ? [[e.question, e] as const] : [])));
  const won = new Set(log.flatMap((e) => (e.kind === 'mark' && got(e.mark) ? [e.question] : [])));
  const standing = new Set<string>();
  const place = (e: { row: string; level: number }) => `${e.row} ${pointsFor(e.level)}`;
  return log.flatMap((e): Line[] => {
    if (e.kind === 'shown') return won.has(e.question) ? [] : [{ title: 'Nobody got it', points: 0, about: place(e), text: e.text, answer: e.answer }];
    if (e.kind === 'adjust') return [{ title: `Changed by hand: ${nameOf(e.id, e.name)}`, points: e.points, about: '' }];
    if (e.kind === 'removed') return [{ title: `${nameOf(e.id, e.name)} was removed`, points: 0, about: `Had ${e.score} points` }];
    if (e.kind === 'round') return [];
    const about = place(e);
    if (e.kind === 'dropped') return [{ title: 'Question thrown out', points: 0, about }];
    const name = nameOf(e.id, e.name), key = `${e.question} ${e.id}`;
    if (e.kind === 'undo') {
      standing.delete(key);
      return [{ title: `Ruling on ${name} taken back`, points: e.points, about }];
    }
    const changed = standing.has(key);
    standing.add(key);
    const title = changed ? `${name}: changed to ${CHANGED[e.mark]}` : e.mark === 'right' ? `${name} got it` : e.mark === 'half' ? `${name} got half` : `${name} missed`;
    const q = got(e.mark) ? shown.get(e.question) : undefined;
    return [{ title, points: e.points, about, text: q?.text, answer: q?.answer }];
  });
}

/** The history, newest first. `nameOf` gives the name a player has now. */
export function historyLines(log: Entry[], nameOf: (id: string, then: string) => string = (_, then) => then): Line[] {
  const rounds: Entry[][] = [[]];
  for (const e of log) if (e.kind === 'round') rounds.push([]); else rounds[rounds.length - 1].push(e);
  return rounds.flatMap((round, i) => [...(i ? [{ title: `Round ${i + 1}`, points: 0, about: '' }] : []), ...roundLines(round, nameOf)]).reverse();
}
