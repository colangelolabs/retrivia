import type { Question } from './game';
import { checkAnswer, editDistance, normalize, typosAllowed } from './match';

/** What the host is told about an answer somebody said out loud. Only advice, and never the answer itself. */
export type Heard = 'right' | 'close' | 'wrong';

const SMALL = new Set(['and', 'of', 'in', 'on', 'at', 'to', 'for', 'from', 'by', 'with', 'or', 'is', 'it', 'its', 'im', 'um', 'my', 'i', 'think', 'no', 'not', 'what', 'who']);
const alike = (a: string, b: string) => a === b || editDistance(a, b, typosAllowed(b)) <= typosAllowed(b);

/**
 * Checks what the host typed. A studying reader types the whole answer, but people say part of it ("Crosby")
 * or more than it ("I think it is ..."), so one real word of an answer, or half of its short ones, is enough to be called close.
 */
export function hear(typed: string, q: Pick<Question, 'text' | 'answer' | 'also'>): Heard {
  const verdict = checkAnswer(typed, q.answer, q.also, q.text).kind;
  if (verdict !== 'wrong') return verdict === 'correct' ? 'right' : 'close';
  const asked = new Set(normalize(q.text).split(' '));
  const words = (s: string) => normalize(s).split(' ').filter((w) => w && !SMALL.has(w));
  const said = words(typed);
  const close = [q.answer, ...q.also].some((a) => {
    // Words that are in the question say nothing, unless the answer has no others.
    const own = words(a).filter((w) => !asked.has(w));
    const wanted = own.length ? own : words(a);
    const matched = wanted.filter((w) => said.some((s) => alike(s, w)));
    return matched.some((w) => w.length > 3) || (matched.length > 0 && matched.length * 2 >= wanted.length);
  });
  return close ? 'close' : 'wrong';
}

/** Whether a name was said, by itself or among other words. A small typo still counts. */
function named(typed: string, names: string[]): Heard {
  const said = normalize(typed).split(' ');
  const found = names.map(normalize).some((name) => {
    const n = name.split(' ').length;
    return said.some((_, i) => [n - 1, n, n + 1].some((length) => length > 0 && alike(said.slice(i, i + length).join(' '), name)));
  });
  return found ? 'right' : names.map((answer) => hear(typed, { text: '', answer, also: [] })).find((h) => h !== 'wrong') ?? 'wrong';
}

/** The same check for a tune, where the song and the artist each count. Any one of several artists will do. */
export function hearTune(typed: string, title: string, artist: string): { song: Heard; artist: Heard } {
  return { song: named(typed, [title, title.replace(/\s*\(.*?\)/g, '')]), artist: named(typed, [artist, ...artist.split(' and ')]) };
}
