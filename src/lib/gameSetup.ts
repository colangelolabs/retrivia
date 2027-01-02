// How a game is put together: the host's settings, and the dealing of a board from the questions
// those settings allow. Pure functions.
import { MAX_ROWS, type Question } from './game';
import type { Card } from './types';

/** Everything the host chooses. New settings go here, with a default. */
export interface GameSettings {
  /** How many questions to take from each source, by source id. REGULAR is the shared question bank. */
  mix: Record<string, number>;
  /** The regular questions are one row that mixes every subject. Otherwise each subject has a row, and `subjects` counts. */
  general: boolean;
  /** Subjects for the regular questions. Empty means any. */
  subjects: string[];
  /** Decades and genres for Name That Tune. Empty means any. */
  songs: string[];
  /** Empty means every level. */
  levels: number[];
  pictures: boolean;
  sounds: boolean;
  losePoints: boolean;
  /** Players take turns as judge, so that the host does not have to rule on every answer. */
  judging: boolean;
  /** Seconds to answer after buzzing first. 0 for no limit. */
  answerSeconds: number;
  /** The host's own name when they play too, or '' when they only run the game. */
  hostName: string;
}

export const REGULAR = 'regular';
export const GENERAL_TITLE = 'General trivia';
/** Every deck of emoji puzzles as one source. */
export const EMOJIS = 'emojis';
export const EMOJIS_TITLE = 'Emojis';
/** The closest-guess questions of every pack, chosen apart from the packs they come in. */
export const CLOSEST = 'closest';
/** Questions that the judge makes up and says out loud. */
export const OUT_LOUD = 'out-loud';
export const OUT_LOUD_TITLE = 'Make one up';
/** A place on the board for a question still to be made up, `each` of every level. */
export function outLoud(each: number, id: () => string = () => crypto.randomUUID()): Question[] {
  return [1, 2, 3].flatMap((level) => Array.from({ length: each }, (): Question => ({
    id: `${OUT_LOUD}-${id()}`, row: OUT_LOUD_TITLE, level, text: 'Listen! This one is asked out loud.', answer: '', also: [], note: '', picture: null, pictureAlt: '', sound: null, credit: '', own: true,
  })));
}
/** The most sources one game can mix: each gets at least one row of the board. */
export const MAX_SOURCES = MAX_ROWS;
export const DEFAULT_SETTINGS: GameSettings = { mix: {}, general: true, subjects: [], songs: [], levels: [], pictures: true, sounds: true, losePoints: false, judging: false, answerSeconds: 5, hostName: '' };

/** How many questions the quick mix takes from each of its sources. */
export const QUICK_EACH = 5;
/**
 * A mix for a host who would rather not choose: the categories anyone can play, and none of the narrow ones.
 * One that this device does not have, or has no questions in, is left out. `tunes` is the id of Name That Tune.
 */
export function quickMix(sources: { id: string; kind: 'pack' | 'deck'; title: string; size: number }[], tunes: string): Record<string, number> {
  const find = (kind: 'pack' | 'deck', title: RegExp) => sources.find((s) => s.kind === kind && s.size > 0 && title.test(s.title))?.id;
  const ids = [REGULAR, find('pack', /^rebus\b/i), find('deck', /^emojis$/i), find('pack', /\blogos?\b/i), tunes, find('deck', /^word scramble$/i)];
  return Object.fromEntries(ids.filter((id): id is string => !!id).map((id) => [id, QUICK_EACH]));
}

/** A question from the shared bank or a deck, as a game uses it. */
export function cardQuestion(c: Pick<Card, 'id' | 'question' | 'answer' | 'note' | 'alternatives' | 'difficulty' | 'source'>, row: string, picture: string | null): Question {
  return {
    id: c.id, row, level: c.difficulty, text: c.question, answer: c.answer, also: c.alternatives, note: c.note, picture, pictureAlt: picture ? 'Picture for this question' : '',
    sound: null, credit: c.source === 'opentdb' ? 'Question: Open Trivia Database, CC BY-SA 4.0' : '',
  };
}

/** Moves the closest-guess questions out of the packs, into a source of their own. */
export function splitClosest(packs: Record<string, Question[]>): Record<string, Question[]> {
  const rest = Object.entries(packs).map(([id, questions]) => [id, questions.filter((q) => !q.closest)]);
  return { ...Object.fromEntries(rest), [CLOSEST]: Object.values(packs).flat().filter((q) => q.closest) };
}

/** What a pack holds that a game can use under these settings. */
export function allowed(questions: Question[], s: Pick<GameSettings, 'levels' | 'pictures' | 'sounds'>, used: ReadonlySet<string> = new Set()): Question[] {
  return questions.filter((q) => !used.has(q.id) && (!s.levels.length || s.levels.includes(q.level)) && (s.pictures || !q.picture) && (s.sounds || !q.sound));
}

function shuffle<T>(list: T[], random: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** A source of questions. `title` names the row that gathers its smaller subjects. */
export interface Source { title: string; questions: Question[]; count: number }

/** Takes one of the wanted level where there is one, from the subject this row has had least of. */
function next(left: Question[], level: number, had: Map<string | undefined, number>): Question {
  const times = (q: Question) => had.get(q.subject) ?? 0;
  const right = left.filter((q) => q.level === level);
  const best = (right.length ? right : left).reduce((a, b) => (times(b) < times(a) ? b : a));
  had.set(best.subject, times(best) + 1);
  return left.splice(left.indexOf(best), 1)[0];
}

/** Takes `count` questions in at most `rows` rows, going round the rows and levels in turn. Each row starts a level above the one before, so that a short round has every level too. */
function take({ title, questions, count }: Source, rows: number, random: () => number): Question[] {
  const byRow = new Map<string, Question[]>();
  for (const q of shuffle(questions, random)) byRow.set(q.row, [...(byRow.get(q.row) ?? []), q]);
  const share = Math.ceil(count / rows);
  const names = [...byRow.keys()].sort((a, b) => Math.min(share, byRow.get(b)!.length) - Math.min(share, byRow.get(a)!.length));
  const fits = names.slice(0, rows).reduce((n, name) => n + byRow.get(name)!.length, 0) >= Math.min(count, questions.length);
  // One row for many subjects, or subjects too small to fill the board: gather what is left over into one row.
  if (names.length > rows && (rows === 1 || !fits)) {
    const rest = shuffle(names.splice(rows - 1).flatMap((name) => byRow.get(name)!), random);
    // A subject with the same name as the pack that has its own row takes the rest in, and is not written over.
    const own = names.includes(title) ? byRow.get(title)! : [];
    if (!own.length) names.push(title);
    byRow.set(title, [...own, ...rest.map((q) => ({ ...q, row: title }))]);
  }
  const board = names.slice(0, rows).map((name) => byRow.get(name)!);
  const had = board.map(() => new Map<string | undefined, number>());
  const out: Question[] = [];
  for (let turn = 0; out.length < count && board.some((left) => left.length); turn++) {
    for (const [i, left] of board.entries()) {
      if (!left.length || out.length >= count) continue;
      out.push(next(left, ((turn + i) % 3) + 1, had[i]));
    }
  }
  return out;
}

/** What makes two questions the same: a question can be in two sources, and many flags share their words. */
const sameAs = (q: Question) => (q.own ? q.id : [q.text, q.picture, q.sound, q.clip?.video].join('|'));

/** Deals a board from at most MAX_ROWS sources, with no question twice. Each gets a row, and the larger shares get the rows left over, if they have the subjects for them. */
export function deal(sources: Source[], random: () => number = Math.random): Question[] {
  const wanted = sources.filter((s) => s.count > 0 && s.questions.length > 0).slice(0, MAX_ROWS);
  const rows = wanted.map(() => 1);
  const most = wanted.map((s) => new Set(s.questions.map((q) => q.row)).size);
  // A row is only added while each row of that source still gets three questions, so that it can have every level.
  const room = (i: number) => rows[i] < most[i] && wanted[i].count >= 3 * (rows[i] + 1);
  for (let spare = MAX_ROWS - wanted.length; spare > 0 && rows.some((_, i) => room(i)); spare--) {
    const each = wanted.map((s, i) => (room(i) ? s.count / rows[i] : 0));
    rows[each.indexOf(Math.max(...each))]++;
  }
  // The smallest source takes first, because it has the fewest to fall back on.
  const seen = new Set<string>();
  const dealt = wanted.map((): Question[] => []);
  for (const i of [...wanted.keys()].sort((a, b) => wanted[a].questions.length - wanted[b].questions.length)) {
    const fresh = [...new Map(wanted[i].questions.map((q) => [sameAs(q), q])).values()].filter((q) => !seen.has(q.id) && !seen.has(sameAs(q)));
    dealt[i] = take({ ...wanted[i], questions: fresh }, rows[i], random);
    for (const q of dealt[i]) seen.add(q.id).add(sameAs(q));
  }
  return dealt.flat();
}
