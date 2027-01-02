import type { Question } from './game';
import { checkAnswer, editDistance, normalize, typosAllowed } from './match';

/** What the host is told about an answer somebody said out loud. Only advice, and never the answer itself. */
export type Heard = 'right' | 'close' | 'wrong';

const SMALL = new Set(['and', 'of', 'in', 'on', 'at', 'to', 'for', 'from', 'by', 'with', 'or', 'is', 'it', 'its', 'im', 'um', 'my', 'i', 'think', 'no', 'not', 'what', 'who']);
/** Words that may stand around a whole answer without changing it. "Not" and "or" are left out, because they do. */
const AROUND = new Set(['um', 'uh', 'er', 'i', 'im', 'it', 'its', 'is', 'think', 'thinks', 'answer', 'they', 'he', 'she', 'said', 'that', 'thats', 'probably', 'maybe', 'by', 'called', 'of', 'in']);
const alike = (a: string, b: string) => a === b || editDistance(a, b, typosAllowed(b)) <= typosAllowed(b);

/** Roughly how a word sounds, so that the usual ways of misspelling it come out the same. */
const sound = (s: string) => s.replace(/ /g, '').replace(/ph/g, 'f').replace(/ck/g, 'k').replace(/ie|ei|ey/g, 'i').replace(/y/g, 'i').replace(/([a-z])\1+/g, '$1');

/**
 * A slip of the thumb or a misspelling that can be counted without asking. It keeps the first letter and has
 * no digits, and the words are long: "Monet" for "Manet" or "Gambia" for "Zambia" are still the host's call.
 */
function misspelled(typed: string, answer: string): boolean {
  if (!typed || /\d/.test(answer + typed)) return false;
  const letters = answer.replace(/ /g, '').length;
  if (letters >= 5 && sound(typed) === sound(answer)) return true;
  if (typed[0] !== answer[0]) return false;
  return letters >= 8 && editDistance(typed, answer, letters >= 12 ? 2 : 1) <= (letters >= 12 ? 2 : 1);
}

const UNITS: Record<string, number> = { '1': 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9 };
const tens = (w: string) => /^[2-9]0$/.test(w);
/** Normalized text with numbers said in several words put together: "20 1" is 21, "2 1000 and 5" is 2005, and "19 60 9" is 1969. */
function numbers(text: string): string {
  const out: string[] = [];
  for (const word of text.split(' ')) {
    const last = out.at(-1) ?? '';
    const n = Number(last);
    if (word in UNITS && (tens(last) || (/^[1-9]\d0$/.test(last) && n % 100 >= 20))) out[out.length - 1] = String(n + UNITS[word]);
    else if (word === '100' && /^[1-9]$|^1\d$/.test(last)) out[out.length - 1] = String(n * 100);
    else if (word === '1000' && /^[1-9]\d{0,2}$/.test(last)) out[out.length - 1] = String(n * 1000);
    else if (/^\d{1,2}$/.test(word) && /^[1-9]\d?(00|000)$/.test(last)) out[out.length - 1] = String(n + Number(word));
    else if (last === 'and' && /^\d{1,2}$/.test(word) && /00$/.test(out.at(-2) ?? '')) { out.pop(); out[out.length - 1] = String(Number(out.at(-1)) + Number(word)); }
    else out.push(word);
  }
  // A year said in two halves.
  for (let i = 0; i + 1 < out.length; i++) if (/^(1[0-9]|20)$/.test(out[i]) && /^[1-9]\d$/.test(out[i + 1])) out.splice(i, 2, out[i] + out[i + 1]);
  return out.join(' ');
}
const plain = (s: string) => numbers(normalize(s));

/**
 * Checks what the host typed. A studying reader types the whole answer, but people say part of it ("Crosby")
 * or more than it ("I think it is ..."), and the host types it in a hurry. It is right when all that matters
 * of the answer is there, allowing for misspellings, and close when only some of it is.
 */
export function hear(typed: string, q: Pick<Question, 'text' | 'answer' | 'also'>): Heard {
  const verdict = checkAnswer(typed, q.answer, q.also, q.text).kind;
  if (verdict === 'correct') return 'right';
  const answers = [q.answer, ...q.also].filter((a) => a.trim());
  const heard = plain(typed);
  const said = heard.split(' ').filter(Boolean);
  if (!said.length) return 'wrong';
  const asked = new Set(plain(q.text).split(' '));
  const words = (s: string) => s.split(' ').filter((w) => w && !SMALL.has(w));
  const meant = said.filter((w) => !AROUND.has(w)).join(' ');
  for (const answer of answers) {
    const a = plain(answer);
    if (!a) continue;
    const bare = a.split(' ').filter((w) => !AROUND.has(w)).join(' ') || a;
    // The whole answer, perhaps misspelled or with words around it.
    if (heard === a || meant === bare || misspelled(heard, a) || misspelled(meant, bare)) return 'right';
    // All of it but words that the question has already said, as "Pacific" for the largest ocean.
    const own = words(a).filter((w) => !asked.has(w));
    if (own.length && own.length < words(a).length && (meant === own.join(' ') || misspelled(meant, own.join(' ')))) return 'right';
    // A person's last name, when the question asks who.
    const name = /^(?:[A-Z][\w'’.-]* ){1,2}[A-Z][a-z'’-]{2,}$/.test(answer) ? a.split(' ').at(-1)! : '';
    if (/\bwho(se|m)?\b/i.test(q.text) && name.length >= 4 && !asked.has(name) && (meant === name || misspelled(meant, name))) return 'right';
  }
  if (verdict === 'close') return 'close';
  const close = answers.some((a) => {
    // Words that are in the question say nothing, unless the answer has no others.
    const own = words(plain(a)).filter((w) => !asked.has(w));
    const wanted = own.length ? own : words(plain(a));
    const matched = wanted.filter((w) => words(heard).some((s) => alike(s, w)));
    return matched.some((w) => w.length > 3) || (matched.length > 0 && matched.length * 2 >= wanted.length);
  });
  return close ? 'close' : 'wrong';
}

/** Whether a name was said, by itself or among other words. A small typo still counts. */
function named(typed: string, names: string[]): Heard {
  const said = plain(typed).split(' ');
  const found = names.map(plain).some((name) => {
    const n = name.split(' ').length;
    return said.some((_, i) => [n - 1, n, n + 1].some((length) => {
      const part = said.slice(i, i + length).join(' ');
      return length > 0 && (alike(part, name) || misspelled(part, name));
    }));
  });
  return found ? 'right' : names.map((answer) => hear(typed, { text: '', answer, also: [] })).find((h) => h !== 'wrong') ?? 'wrong';
}

/** The same check for a tune, where the song and the artist each count. Any one of several artists will do, and a singer's last name. */
export function hearTune(typed: string, title: string, artist: string): { song: Heard; artist: Heard } {
  const each = [artist, ...artist.split(' and ')];
  // "Swift" for Taylor Swift. Only for a two-word name, not a band's such as The White Stripes.
  const lasts = each.filter((a) => /^[A-Z][a-z]+ [A-Z][a-z]{3,}$/.test(a)).map((a) => a.split(' ')[1]);
  return { song: named(typed, [title, title.replace(/\s*\(.*?\)/g, '')]), artist: named(typed, [...each, ...lasts]) };
}
