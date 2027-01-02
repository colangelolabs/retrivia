import GROUPS from './aliases';
import { plainMath } from './math';

/** What the app decided about a typed answer. */
export type Verdict =
  | { kind: 'correct'; via: 'exact' | 'alternative' | 'alias'; matched: string }
  | { kind: 'close'; via: 'typo' | 'prefix'; suggestion: string }
  | { kind: 'wrong' };

const NUMBER_WORDS: Record<string, string> = {
  zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9',
  ten: '10', eleven: '11', twelve: '12', thirteen: '13', fourteen: '14', fifteen: '15', sixteen: '16',
  seventeen: '17', eighteen: '18', nineteen: '19', twenty: '20', thirty: '30', forty: '40', fifty: '50',
  sixty: '60', seventy: '70', eighty: '80', ninety: '90', hundred: '100', thousand: '1000',
  first: '1', second: '2', third: '3', fourth: '4', fifth: '5', sixth: '6', seventh: '7', eighth: '8', ninth: '9', tenth: '10',
};
const ROMAN: Record<string, string> = {
  ii: '2', iii: '3', iv: '4', vi: '6', vii: '7', viii: '8', ix: '9', xi: '11', xii: '12', xiii: '13', xiv: '14', xv: '15', xvi: '16',
};
// Word-level shorthands that mean the same inside any answer.
const TOKENS: Record<string, string> = {
  st: 'saint', ste: 'saint', mt: 'mount', dr: 'doctor', jr: 'junior', sr: 'senior', vs: 'versus', v: 'versus',
  km: 'kilometer', kms: 'kilometer', kilometre: 'kilometer', kilometres: 'kilometer', kilometers: 'kilometer',
  kg: 'kilogram', kgs: 'kilogram', kilograms: 'kilogram', kilogramme: 'kilogram',
  cm: 'centimeter', centimetre: 'centimeter', centimeters: 'centimeter', mm: 'millimeter', millimetre: 'millimeter',
  metre: 'meter', metres: 'meter', meters: 'meter', litre: 'liter', litres: 'liter', liters: 'liter',
  mph: 'miles per hour', lb: 'pound', lbs: 'pound', pounds: 'pound', oz: 'ounce', ounces: 'ounce',
  jan: 'january', feb: 'february', apr: 'april', jun: 'june', jul: 'july', aug: 'august',
  sep: 'september', sept: 'september', oct: 'october', nov: 'november', dec: 'december',
  pct: 'percent', '%': 'percent',
};

/** Lowercase, strip accents and punctuation, drop articles, and unify numbers and common shorthands. */
export function normalize(text: string): string {
  const cleaned = text
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/%/g, ' percent ')
    .replace(/(\d)(st|nd|rd|th)\b/g, '$1')
    .replace(/['’`.]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return cleaned
    .split(' ')
    .filter((w) => w && w !== 'the' && w !== 'a' && w !== 'an')
    .map((w) => NUMBER_WORDS[w] ?? ROMAN[w] ?? TOKENS[w] ?? w)
    .join(' ');
}

const ONES = 'one two three four five six seven eight nine'.split(' ');
const SPOKEN = new RegExp(`\\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)[ -](${ONES.join('|')})\\b`, 'g');

/**
 * One spelling for a math answer and for what somebody types or says it as, so that "sqrt(x)", "square root of x"
 * and "√x" are the same and no sign is ever thrown away, as normalize would.
 */
export function mathKey(text: string): string {
  return plainMath(text).toLowerCase()
    .replace(/(\d),(?=\d{3})/g, '$1')
    .replace(SPOKEN, (_, ten: string, one: string) => String(Number(NUMBER_WORDS[ten]) + ONES.indexOf(one) + 1))
    .replace(/\b[a-z]+\b/g, (w) => (Object.prototype.hasOwnProperty.call(NUMBER_WORDS, w) ? NUMBER_WORDS[w] : w))
    .replace(/²/g, '^2').replace(/³/g, '^3')
    .replace(/\b(square root|sqrt|root)( of)?\b/g, '√')
    .replace(/\bsquared\b/g, '^2').replace(/\bcubed\b/g, '^3').replace(/\bto the power( of)?\b/g, '^')
    .replace(/\bpi\b/g, 'π')
    .replace(/\bcosine\b/g, 'cos').replace(/\bsine\b/g, 'sin').replace(/\b(sin|cos|tan|log) of\b/g, '$1')
    .replace(/\b(divided by|over)\b|÷/g, '/')
    .replace(/\bplus\b/g, '+').replace(/\b(minus|negative)\b|−/g, '-')
    .replace(/\b(times|multiplied by)\b|[×·]/g, '*')
    .replace(/\bequals?( to)?\b/g, '=')
    .replace(/\bdegrees?\b|°/g, '')
    .replace(/[^a-z0-9π√+\-*/^=().%!]+/g, ' ')
    .replace(/\.(?!\d)/g, '')
    .replace(/√ +/g, '√').replace(/ *\^ */g, '^')
    .replace(/\((√?[a-z0-9.π]+)\)/g, '$1')
    .replace(/([0-9π]) *\* *(?=[a-z(π√])/g, '$1')
    .trim()
    // Spaces say nothing, except between two numbers.
    .replace(/ (?=\D)/g, '').replace(/(\D) /g, '$1');
}

/** Whether an answer holds math, which is then matched sign for sign. */
export const isMath = (answers: string[]) => answers.some((a) => a.includes('\\('));

/** Letters joined by no-break spaces are a word scramble, as in "Unscramble this animal: E G I R T". public/tv.js has the same test. */
export const SCRAMBLE = /^(.*:) ([A-Z](?:\u00a0[A-Z])+)$/;
/** "Name this movie: " and then only emojis, which show large. public/tv.js has the same test and draws them as pictures. */
export const EMOJI_PUZZLE = /^(.*:) ((?:\p{Extended_Pictographic}\ufe0f?)+)$/u;

/** Whether two questions are worded the same. Emojis count, because in an emoji puzzle they are the question. */
export function sameWording(a: string, b: string): boolean {
  const emojis = (s: string) => (s.match(/\p{Extended_Pictographic}/gu) ?? []).join('');
  return normalize(a) === normalize(b) && emojis(a) === emojis(b);
}

function singular(s: string): string {
  return s.length > 3 && s.endsWith('s') && !s.endsWith('ss') ? s.slice(0, -1) : s;
}
const same = (a: string, b: string) => a === b || singular(a) === singular(b);

// Normalized name -> ids of the groups it belongs to.
const ALIAS_INDEX = new Map<string, number[]>();
const ALIAS_GROUPS = GROUPS.map((g) => g.map(normalize));
ALIAS_GROUPS.forEach((group, i) => group.forEach((name) => ALIAS_INDEX.set(name, [...(ALIAS_INDEX.get(name) ?? []), i])));

function aliasesOf(name: string): string[] {
  return (ALIAS_INDEX.get(name) ?? []).flatMap((i) => ALIAS_GROUPS[i]).filter((n) => n !== name);
}

/** Edit distance where a swap of two neighbouring letters counts as one edit. Stops early past `max`. */
export function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const rows = a.length + 1, cols = b.length + 1;
  const d: number[][] = Array.from({ length: rows }, (_, i) => [i, ...new Array<number>(cols - 1).fill(0)]);
  for (let j = 0; j < cols; j++) d[0][j] = j;
  for (let i = 1; i < rows; i++) {
    let best = Infinity;
    for (let j = 1; j < cols; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      best = Math.min(best, d[i][j]);
    }
    if (best > max) return max + 1;
  }
  return d[a.length][b.length];
}

/** How many typos an answer of this length may contain. Answers with digits must be exact. */
export function typosAllowed(answer: string): number {
  if (/\d/.test(answer)) return 0;
  const letters = answer.replace(/ /g, '').length;
  return letters < 5 ? 0 : letters < 10 ? 1 : 2;
}

/**
 * Compare a typed answer with a card.
 * - correct: an exact match, one of the card's own alternatives, or a built-in shorthand
 * - close: a typo or an unfinished answer; the app asks "Did you mean ...?" before counting it
 * - wrong: anything else
 */
export function checkAnswer(typed: string, answer: string, alternatives: string[] = [], question = ''): Verdict {
  const originals = [answer, ...alternatives].filter((s) => s.trim());
  // Math has no typos or shorthands: a sign or a letter out of place is another answer.
  if (isMath(originals)) {
    const key = mathKey(typed);
    const i = key ? originals.findIndex((c) => mathKey(c) === key) : -1;
    return i === -1 ? { kind: 'wrong' } : { kind: 'correct', via: i === 0 ? 'exact' : 'alternative', matched: originals[i] };
  }
  const t = normalize(typed);
  if (!t) return { kind: 'wrong' };
  const accepted = originals.map((s) => normalize(plainMath(s)));

  const exact = accepted.findIndex((c) => same(c, t));
  if (exact !== -1) return { kind: 'correct', via: exact === 0 ? 'exact' : 'alternative', matched: originals[exact] };

  // A built-in shorthand counts unless the question already contains it, as in
  // "What does NASA stand for?", where typing "NASA" should not be accepted.
  const q = ` ${normalize(plainMath(question))} `;
  const givenAway = q.includes(` ${t} `);
  if (!givenAway) {
    for (let i = 0; i < accepted.length; i++) {
      if (aliasesOf(accepted[i]).some((alias) => same(alias, t))) return { kind: 'correct', via: 'alias', matched: originals[i] };
    }
  }

  for (let i = 0; i < accepted.length; i++) {
    const targets = givenAway ? [accepted[i]] : [accepted[i], ...aliasesOf(accepted[i])];
    for (const target of targets) {
      const allowed = typosAllowed(target);
      if (allowed > 0 && editDistance(t, target, allowed) <= allowed) return { kind: 'close', via: 'typo', suggestion: originals[i] };
    }
  }

  // An unfinished answer: at least 4 letters and half of a long answer, matching from the start.
  for (let i = 0; i < accepted.length; i++) {
    const c = accepted[i];
    if (c.length >= 7 && !/\d/.test(c) && t.length >= 4 && t.length * 2 >= c.length && c.startsWith(t)) {
      return { kind: 'close', via: 'prefix', suggestion: originals[i] };
    }
  }
  return { kind: 'wrong' };
}
