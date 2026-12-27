// How a game is put together: the host's settings, and the dealing of a board from the questions
// those settings allow. Pure functions.
import { MAX_ROWS, type Question } from './game';
import type { Card } from './types';

/** Everything the host chooses. New settings go here, with a default. */
export interface GameSettings {
  /** How many questions to take from each source, by source id. REGULAR is the shared question bank. */
  mix: Record<string, number>;
  /** Subjects for the regular questions. Empty means any. */
  subjects: string[];
  /** Decades and genres for Name That Tune. Empty means any. */
  songs: string[];
  /** Empty means every level. */
  levels: number[];
  pictures: boolean;
  sounds: boolean;
  losePoints: boolean;
  /** Seconds to answer after buzzing first. 0 for no limit. */
  answerSeconds: number;
  /** The host's own name when they play too, or '' when they only run the game. */
  hostName: string;
}

export const REGULAR = 'regular';
/** The closest-guess questions of every pack, chosen apart from the packs they come in. */
export const CLOSEST = 'closest';
/** The most sources one game can mix: each gets at least one row of the board. */
export const MAX_SOURCES = MAX_ROWS;
export const DEFAULT_SETTINGS: GameSettings = { mix: {}, subjects: [], songs: [], levels: [], pictures: true, sounds: true, losePoints: false, answerSeconds: 5, hostName: '' };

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
    names.push(title);
    byRow.set(title, rest.map((q) => ({ ...q, row: title })));
  }
  const board = names.slice(0, rows).map((name) => byRow.get(name)!);
  const out: Question[] = [];
  for (let turn = 0; out.length < count && board.some((left) => left.length); turn++) {
    for (const [i, left] of board.entries()) {
      if (!left.length || out.length >= count) continue;
      const wanted = left.findIndex((q) => q.level === ((turn + i) % 3) + 1);
      out.push(...left.splice(Math.max(wanted, 0), 1));
    }
  }
  return out;
}

/** Deals a board from at most MAX_ROWS sources. Each gets a row, and the larger shares get the rows left over. */
export function deal(sources: Source[], random: () => number = Math.random): Question[] {
  const wanted = sources.filter((s) => s.count > 0 && s.questions.length > 0).slice(0, MAX_ROWS);
  const rows = wanted.map(() => 1);
  for (let spare = MAX_ROWS - wanted.length; wanted.length && spare > 0; spare--) {
    const each = wanted.map((s, i) => s.count / rows[i]);
    rows[each.indexOf(Math.max(...each))]++;
  }
  return wanted.flatMap((s, i) => take(s, rows[i], random));
}
