import { describe, expect, it } from 'vitest';
import { adjust, correct, drop, endGo, guess, join, judge, keepHistory, LEAD_MS, mayJudge, MAX_PLAYERS, MOST_READ_MS, newGame, openNow, pick, READ_MS, readMs, remove, REOPEN_MS, reveal, rule, setMark, SETTLE_MS, sitOut, skip, split, start, STEAL_MS, takeOver, tap, tick, toBoard, undo, viewOf, wordFor, type Game, type Question } from './game';
import { historyLines } from './history';
import { allowed, CLOSEST, deal, OUT_LOUD_TITLE, outLoud, quickMix, REGULAR, splitClosest } from './gameSetup';

const q = (id: string, row = 'History', level = 1, more: Partial<Question> = {}): Question => ({
  id, row, level, text: `Question ${id}`, answer: `SECRET-${id}`, also: [`ALSO-${id}`], note: `NOTE-${id}`, picture: null, pictureAlt: '', sound: null, credit: `CREDIT-${id}`, ...more,
});
const T = 1_000_000;

const RULES = { losePoints: false, answerMs: 5000 };
const empty = newGame('', [], RULES);

/** A game with four players and one question of each level up for grabs, Ann choosing first. */
function started(rules = RULES): Game {
  let g = newGame('Test', [q('a'), q('b', 'History', 2), q('c', 'Music', 3)], rules);
  for (const name of ['Ann', 'Ben', 'Cat', 'Dan']) g = join(g, name.toLowerCase(), name);
  return start(g, () => 0);
}
const asked = (rules = RULES) => pick(started(rules), 'ann', 'Music', 3, T);
const OPEN = T + LEAD_MS;
const scores = (g: Game) => Object.fromEntries(g.players.map((p) => [p.name, p.score]));
const SETTLED = OPEN + SETTLE_MS;
/** Presses one millisecond apart, with the first of them announced at SETTLED. */
const buzzed = (ids: string[], rules = RULES) => tick(ids.reduce((g, id, i) => tap(g, id, 1, OPEN + i, OPEN + i), asked(rules)), SETTLED);

describe('joining', () => {
  it('numbers a name that is taken and keeps the first', () => {
    expect(join(join(empty, '1', ' Sam '), '2', 'sam').players.map((p) => p.name)).toEqual(['Sam', 'sam 2']);
  });
  it('keeps the score of someone who joins again', () => {
    const g = judge(reveal(buzzed(['ben']), SETTLED), 'right', SETTLED);
    expect(join(g, 'ben', 'Ben').players.find((p) => p.id === 'ben')?.score).toBe(300);
  });
  it('stops at the most players and refuses an empty name', () => {
    let g = empty;
    for (let i = 0; i < MAX_PLAYERS + 3; i++) g = join(g, `p${i}`, `P${i}`);
    expect(g.players).toHaveLength(MAX_PLAYERS);
    expect(join(empty, 'x', '   ').players).toHaveLength(0);
  });
});

describe('who buzzed first', () => {
  it('goes by when the buzzer was pressed, not when that arrived', () => {
    let g = tap(asked(), 'ann', 1, OPEN + 400, OPEN + 410);
    g = tap(g, 'ben', 1, OPEN + 350, OPEN + 800);
    expect(tick(g, OPEN + 410 + SETTLE_MS).up).toBe('ben');
  });
  it('announces nobody until the slower phones have had their chance', () => {
    const g = tick(tap(asked(), 'ann', 1, OPEN + 400, OPEN + 410), OPEN + 600);
    expect(viewOf(g)).toMatchObject({ up: null, heard: ['ann'], dueAt: null });
  });
  it('does not displace an announced player when an earlier press arrives late', () => {
    const g = buzzed(['ann']);
    expect(tap(g, 'ben', 1, OPEN - 50, SETTLED + 300)).toMatchObject({ up: 'ann', taps: [] });
  });
  it('ignores presses before the buzzers open, for another question, twice, or from a stranger', () => {
    const g = asked();
    expect(tap(g, 'ann', 1, OPEN - 5, OPEN - 1)).toBe(g);
    expect(tap(g, 'ann', 0, OPEN, OPEN + 1)).toBe(g);
    expect(tap(g, 'zed', 1, OPEN, OPEN + 1)).toBe(g);
    const once = tap(g, 'ann', 1, OPEN, OPEN + 1);
    expect(tap(once, 'ann', 1, OPEN, OPEN + 2)).toBe(once);
  });
  it('limits how far back a phone can date its press', () => {
    expect(tap(asked(), 'ann', 1, 0, OPEN + 10_000).taps[0].at).toBe(OPEN + 8000);
    expect(tap(asked(), 'ann', 1, Infinity, OPEN + 10).taps).toHaveLength(0);
  });
});

describe('what each buzzer is doing', () => {
  const shown = (g: Game, away: string[] = []) => viewOf(g, away).buzzers;
  it('tells the first press from the ones behind it, before and after it is announced', () => {
    expect(shown(tap(asked(), 'ben', 1, OPEN, OPEN))).toEqual({ ann: 'ready', ben: 'buzzed', cat: 'ready', dan: 'ready' });
    const g = tap(buzzed(['ann', 'ben']), 'cat', 1, SETTLED + 100, SETTLED + 100);
    expect(shown(g, ['dan'])).toEqual({ ann: 'first', ben: 'beaten', cat: 'beaten', dan: 'away' });
  });
  it('makes everyone but whoever missed ready again', () => {
    expect(shown(endGo(buzzed(['ann', 'ben']), SETTLED))).toEqual({ ann: 'wrong', ben: 'ready', cat: 'ready', dan: 'ready' });
  });
  it('keeps the marks on the board, and starts the next question clean', () => {
    const board = judge(reveal(buzzed(['ann', 'ben']), SETTLED), 'right', SETTLED);
    expect(shown(board)).toMatchObject({ ann: 'right', cat: 'idle' });
    expect(shown(pick(board, board.picker, 'History', 1, SETTLED))).toMatchObject({ ann: 'ready', ben: 'ready' });
  });
});

describe('after a miss', () => {
  const missed = endGo(buzzed(['ann', 'ben']), SETTLED + 1000);
  const reopened = SETTLED + 1000 + REOPEN_MS;
  it('opens the buzzers afresh, so an earlier press does not count', () => {
    expect(viewOf(missed)).toMatchObject({ phase: 'ask', up: null, heard: [], turn: 2, openAt: reopened, answer: null });
    expect(tap(missed, 'ben', 1, OPEN + 1, reopened + 10)).toBe(missed);
    expect(tick(tap(missed, 'ben', 2, reopened + 5, reopened + 10), reopened + 10 + SETTLE_MS).up).toBe('ben');
  });
  it('keeps out whoever missed', () => {
    expect(tap(missed, 'ann', 2, reopened + 5, reopened + 10)).toBe(missed);
  });
  it('shows the answer once everyone here has missed, and lets a mark be changed after', () => {
    const alone = endGo(tick(tap(pick(start(join(newGame('', [q('a')], RULES), 'ann', 'Ann'), () => 0), 'ann', 'History', 1, T), 'ann', 1, OPEN, OPEN), SETTLED), SETTLED);
    expect(viewOf(alone)).toMatchObject({ phase: 'pick', up: null, picker: 'ann', marks: { ann: 'wrong' }, answer: { answer: 'SECRET-a' } });
    expect(scores(setMark(alone, 'ann', 'right')).Ann).toBe(100);
    expect(endGo(buzzed(['ann']), SETTLED, ['ben', 'cat']).phase).toBe('ask');
    expect(endGo(buzzed(['ann']), SETTLED, ['ben', 'cat', 'dan']).phase).toBe('pick');
  });
  it('does not wait for the last player left once they are removed', () => {
    const g = remove(remove(missed, 'ben', SETTLED), 'cat', SETTLED);
    expect(g.phase).toBe('ask');
    expect(remove(g, 'dan', SETTLED).phase).toBe('pick');
  });
});

describe('the time to answer', () => {
  const strict = { ...RULES, losePoints: true };
  it('decides nothing when it runs out: the player stays up until the host marks them', () => {
    const g = buzzed(['ann'], strict);
    expect(g.dueAt).toBe(SETTLED + 5000);
    expect(tick(g, SETTLED + 999_999)).toBe(g);
    expect(viewOf(tick(g, SETTLED + 999_999))).toMatchObject({ up: 'ann', marks: {}, buzzers: { ann: 'first', ben: 'ready' } });
    expect(scores(judge(reveal(g, SETTLED), 'right', SETTLED)).Ann).toBe(300);
    expect(scores(endGo(g, SETTLED + 9000)).Ann).toBe(-300);
  });
  it('can be switched off', () => {
    expect(buzzed(['ann'], { ...RULES, answerMs: 0 })).toMatchObject({ up: 'ann', dueAt: null });
  });
});

describe('marking', () => {
  const shown = (rules = RULES) => reveal(buzzed(['ann'], rules), SETTLED);
  it('pays the points for the difficulty and hands over the choice', () => {
    const g = judge(shown(), 'right', SETTLED);
    expect(scores(g)).toEqual({ Ann: 300, Ben: 0, Cat: 0, Dan: 0 });
    expect(g).toMatchObject({ phase: 'pick', picker: 'ann', up: null });
  });
  it('costs points to miss only when that setting is on', () => {
    expect(scores(judge(shown(), 'wrong', SETTLED)).Ann).toBe(0);
    const strict = { ...RULES, losePoints: true };
    expect(scores(judge(shown(strict), 'wrong', SETTLED)).Ann).toBe(-300);
  });
  it('passes the choice on when nobody gets it', () => {
    expect(judge(shown(), 'wrong', SETTLED)).toMatchObject({ phase: 'pick', picker: 'ben' });
    expect(reveal(asked(), SETTLED)).toMatchObject({ phase: 'pick', picker: 'ben' });
  });
  it('can be changed until the next question', () => {
    const g = judge(shown({ ...RULES, losePoints: true }), 'right', SETTLED);
    const changed = setMark(g, 'ann', 'wrong');
    expect(scores(changed).Ann).toBe(-300);
    expect(changed.picker).toBe('ben');
    // Everything is as it was, and the history tells of both changes.
    const back = setMark(changed, 'ann', 'right');
    expect({ ...back, log: g.log }).toEqual(g);
    expect(back.log).toHaveLength(g.log!.length + 2);
  });
  it('gives half the points for half an answer, and the next choice', () => {
    const g = judge(shown({ ...RULES, losePoints: true }), 'half', SETTLED);
    expect(scores(g).Ann).toBe(150);
    expect(g).toMatchObject({ phase: 'pick', picker: 'ann', boardAt: SETTLED + READ_MS });
    expect(scores(setMark(g, 'ann', 'right')).Ann).toBe(300);
  });
  it('puts a question that cannot be played away, as if it had not been chosen', () => {
    const missed = endGo(shown({ ...RULES, losePoints: true }), SETTLED);
    expect(drop(missed)).toBe(missed);
    const g = asked({ ...RULES, losePoints: true });
    const back = drop({ ...endGo({ ...g, up: 'ben' }, T), phase: 'ask' });
    expect(back).toMatchObject({ phase: 'pick', question: null, asked: g.asked - 1, picker: g.chooser, marks: {} });
    expect(back.players.map((p) => p.score)).toEqual(g.players.map((p) => p.score));
    expect(viewOf(back)).toMatchObject({ answer: null, total: viewOf(g).total - 1 });
  });
  it('lets only the player whose turn it is choose', () => {
    const g = started();
    for (const by of ['ben', 'nobody', null]) expect(pick(g, by, 'Music', 3, T)).toBe(g);
    expect(pick(g, 'ann', 'Music', 3, T).phase).toBe('ask');
  });
  it('gives the choice to whoever comes in after everyone was removed', () => {
    const g = ['ann', 'ben', 'cat', 'dan'].reduce((x, id) => remove(x, id, T), started());
    expect(join(g, 'eve', 'Eve').picker).toBe('eve');
    expect(join(started(), 'eve', 'Eve').picker).toBe('ann');
    expect(join(empty, 'eve', 'Eve').picker).toBeNull();
  });
  it('carries on when the player who is up, or being marked, is removed', () => {
    expect(remove(buzzed(['ann']), 'ann', SETTLED)).toMatchObject({ phase: 'ask', up: null, turn: 2, marks: {} });
    const g = remove(shown(), 'ann', SETTLED);
    expect(g).toMatchObject({ phase: 'pick', up: null, picker: 'ben' });
    expect(['ben', 'cat', 'dan'].reduce((x, id) => remove(x, id, SETTLED), g).picker).toBeNull();
  });
});

describe('showing how a question ended', () => {
  const up = buzzed(['ann']);
  const right = judge(reveal(up, SETTLED), 'right', SETTLED);
  it('holds the board back until it has been read, however it ended', () => {
    expect(viewOf(right)).toMatchObject({ phase: 'pick', marks: { ann: 'right' }, boardAt: SETTLED + READ_MS });
    expect(judge(reveal(up, SETTLED), 'wrong', SETTLED).boardAt).toBe(SETTLED + READ_MS);
    expect(endGo(up, SETTLED, ['ben', 'cat', 'dan'])).toMatchObject({ phase: 'pick', boardAt: SETTLED + READ_MS });
  });
  it('does so when the host gives up on the question, and not while others can still buzz', () => {
    expect(endGo(up, SETTLED)).toMatchObject({ phase: 'ask', boardAt: 0 });
    expect(reveal(asked(), SETTLED)).toMatchObject({ phase: 'pick', boardAt: SETTLED + READ_MS });
  });
  it('gives a long answer more time, up to a limit', () => {
    expect(readMs(q('a'))).toBe(READ_MS);
    expect(readMs(q('a', 'History', 1, { note: 'n'.repeat(100) }))).toBeGreaterThan(READ_MS + 2000);
    expect(readMs(q('a', 'History', 1, { note: 'n'.repeat(900) }))).toBe(MOST_READ_MS);
  });
  it('can be skipped, and starts afresh with the next question', () => {
    expect(skip(right)).toEqual({ ...right, boardAt: 0 });
    expect(pick(right, right.picker, 'History', 1, SETTLED + 9000)).toMatchObject({ phase: 'ask', boardAt: 0 });
  });
  it('follows a corrected mark, with the points', () => {
    const wrong = correct(right, 'ann', 'wrong', SETTLED + 9000);
    expect(wrong).toMatchObject({ marks: { ann: 'wrong' }, boardAt: SETTLED + 9000 + READ_MS });
    expect(scores(wrong).Ann).toBe(0);
    const ben = correct(wrong, 'ben', 'right', SETTLED + 10_000);
    expect(ben).toMatchObject({ picker: 'ben', boardAt: SETTLED + 10_000 + READ_MS });
    expect(scores(ben)).toMatchObject({ Ann: 0, Ben: 300 });
  });
  it('cannot be undone over a mark put right by hand', () => {
    const fixed = correct({ ...right, ruled: { id: 'ann', marks: {}, found: null, late: [] } }, 'ben', 'right', SETTLED + 9000);
    expect(fixed.ruled).toBeNull();
    expect(undo(fixed)).toBe(fixed);
  });
});

describe('a closest guess', () => {
  /** Cat is off by 10, Ben by 20 and Ann by 500. Dan sends nothing. */
  const up = (rules = RULES, number = 1000) => {
    const g = { ...started(rules), board: [q('n', 'Music', 3, { closest: { number, unit: 'people' } })] };
    return pick(g, g.picker, 'Music', 3, T);
  };
  const type = (g: Game, id: string, value: number, n = 1) => guess(g, id, 1, value, n, OPEN + n);
  const all = (rules = RULES) => type(type(type(up(rules), 'ann', 500), 'ben', 1020), 'cat', 990);

  it('pays only the closest, above or below, and gives them the choice', () => {
    const g = toBoard(reveal(all(), SETTLED));
    expect(scores(g)).toEqual({ Ann: 0, Ben: 0, Cat: 300, Dan: 0 });
    expect(g).toMatchObject({ phase: 'pick', picker: 'cat' });
  });
  it('never costs points', () => {
    expect(scores(reveal(all({ ...RULES, losePoints: true }), SETTLED))).toEqual({ Ann: 0, Ben: 0, Cat: 300, Dan: 0 });
  });
  it('pays everyone who is just as close', () => {
    expect(scores(reveal(type(type(all(), 'dan', 1010), 'ann', 990, 2), SETTLED))).toEqual({ Ann: 300, Ben: 0, Cat: 300, Dan: 300 });
  });
  it('shows who was closest before the guesses, unless nobody guessed or the points are taken back', () => {
    const g = reveal(all(), SETTLED);
    expect(g).toMatchObject({ phase: 'judge', boardAt: SETTLED + READ_MS });
    expect(toBoard(g).boardAt).toBe(0);
    expect(reveal(up(), SETTLED).boardAt).toBe(0);
    expect(correct(g, 'cat', 'wrong', SETTLED).boardAt).toBe(0);
  });
  it('pays nobody when nobody guesses, and passes the choice on', () => {
    expect(toBoard(reveal(up(), SETTLED))).toMatchObject({ phase: 'pick', picker: 'ben', marks: {} });
  });
  it('keeps the last guess a player sent, whatever order they arrive in', () => {
    expect(type(type(up(), 'ann', 7, 3), 'ann', 5, 2).guesses).toEqual({ ann: { value: 7, n: 3 } });
  });
  it('ignores a guess that is not a whole number, comes too early or late, or is from a stranger', () => {
    const g = up();
    for (const value of [-1, 1.5, NaN, Infinity, 1e15]) expect(type(g, 'ann', value)).toBe(g);
    expect(guess(g, 'ann', 1, 5, 1, OPEN - 1)).toBe(g);
    expect(guess(g, 'ann', 0, 5, 1, OPEN)).toBe(g);
    expect(type(g, 'zed', 5)).toBe(g);
    const shown = reveal(g, SETTLED);
    expect(type(shown, 'ann', 1000)).toBe(shown);
    expect(guess(asked(), 'ann', 1, 5, 1, OPEN).guesses).toEqual({});
  });
  it('has no buzzer', () => {
    const g = up();
    expect(tap(g, 'ann', 1, OPEN, OPEN + 1)).toBe(g);
  });
  it('shows who has guessed, and neither the guesses nor the answer until it is shown', () => {
    const before = viewOf(all());
    expect(before).toMatchObject({ results: null, answer: null, guessed: { ann: 1, ben: 1, cat: 1 }, question: { unit: 'people' } });
    expect(JSON.stringify(before)).not.toMatch(/990|1020|SECRET|"value"|"closest"/);
    expect(['ann', 'dan'].map((id) => wordFor(before, id))).toEqual(['Guess is in', 'Guessing']);
    const after = viewOf(reveal(all(), SETTLED));
    expect(after.results).toEqual([{ id: 'cat', value: 990, off: 10 }, { id: 'ben', value: 1020, off: 20 }, { id: 'ann', value: 500, off: 500 }]);
    expect(wordFor(after, 'cat')).toBe('Closest');
  });
  it('lets the host give the points to someone else', () => {
    const g = setMark(setMark(reveal(all(), SETTLED), 'cat', 'wrong'), 'dan', 'right');
    expect(scores(g)).toEqual({ Ann: 0, Ben: 0, Cat: 0, Dan: 300 });
    expect(toBoard(g).picker).toBe('dan');
  });
  it('forgets the guess of a player who is removed', () => {
    expect(viewOf(reveal(remove(all(), 'cat', OPEN), SETTLED)).results!.map((r) => r.id)).toEqual(['ben', 'ann']);
  });
  it('is a source of its own, taken out of the packs', () => {
    const packs = splitClosest({ xmas: [q('1'), q('2', 'Numbers', 1, { closest: { number: 5, unit: 'feet' } })] });
    expect(packs.xmas.map((x) => x.id)).toEqual(['1']);
    expect(packs[CLOSEST].map((x) => x.id)).toEqual(['2']);
  });
});

describe('what players are sent', () => {
  it('never holds an answer before it is shown', () => {
    for (const g of [started(), asked(), buzzed(['ann']), endGo(buzzed(['ann']), SETTLED)]) expect(JSON.stringify(viewOf(g))).not.toMatch(/SECRET|ALSO|NOTE|CREDIT/);
  });
  it('never holds which video a tune comes from', () => {
    const g = pick(start(join(newGame('Test', [q('a', 'Songs', 1, { artist: 'SECRET-artist', clip: { video: 'SECRET-video', start: 0 } })], RULES), 'ann', 'Ann'), () => 0), 'ann', 'Songs', 1, T);
    expect(viewOf(g).question).toMatchObject({ tune: true, both: true });
    for (const x of [g, reveal(g, T)]) expect(JSON.stringify(viewOf(x))).not.toMatch(/SECRET-(video|artist)/);
  });
  it('holds only the current answer afterwards', () => {
    const sent = JSON.stringify(viewOf(reveal(asked(), SETTLED)));
    expect(sent).toContain('SECRET-c');
    expect(sent).not.toMatch(/SECRET-[ab]/);
  });
});

describe('a practice press before the game', () => {
  const lobby = join(join(newGame('G', [], { losePoints: false, answerMs: 0 }), 'ann', 'Ann'), 'ben', 'Ben');
  it('shows that the buzzer works, and nothing else', () => {
    const g = tap(lobby, 'ann', 0, 5, 10);
    expect(viewOf(g).buzzers).toEqual({ ann: 'buzzed', ben: 'ready' });
    expect(viewOf(g).heard).toEqual(['ann']);
    expect(tap(g, 'ann', 0, 6, 11)).toBe(g);
    expect(tap(g, 'nobody', 0, 6, 11)).toBe(g);
    expect(start(g, () => 0)).toMatchObject({ phase: 'pick', taps: [] });
  });
});

describe('the quick mix', () => {
  const source = (id: string, kind: 'pack' | 'deck', title: string, size = 10) => ({ id, kind, title, size });
  const all = [source('r', 'pack', 'Rebus puzzles'), source('e', 'deck', 'Emojis'), source('l', 'pack', 'Guess the logo'), source('w', 'deck', 'Word scramble'), source('x', 'pack', 'Christmas'), source('m', 'deck', 'Emoji movies')];
  it('takes the six categories for everyone, and no narrow one', () => {
    expect(quickMix(all, 'tunes')).toEqual({ [REGULAR]: 5, r: 5, e: 5, l: 5, tunes: 5, w: 5 });
  });
  it('leaves out what is not there', () => {
    expect(Object.keys(quickMix([source('r', 'pack', 'Rebus puzzles', 0)], 'tunes'))).toEqual([REGULAR, 'tunes']);
  });
});

describe('dealing a board', () => {
  const pack = (name: string, n: number, subjects = 9) => Array.from({ length: n }, (_, i) => q(`${name}${i}`, `${name} ${i % subjects}`, (i % 3) + 1));
  const source = (title: string, questions: Question[], count: number) => ({ title, questions, count });
  it('takes the asked-for number from each source, in at most six rows', () => {
    const board = deal([source('Xmas', pack('xmas', 90), 10), source('Flags', pack('flags', 50, 1), 5), source('Mixed', pack('bank', 100), 15)]);
    const from = (name: string) => board.filter((x) => x.id.startsWith(name)).length;
    expect([from('xmas'), from('flags'), from('bank')]).toEqual([10, 5, 15]);
    expect(new Set(board.map((x) => x.row)).size).toBeLessThanOrEqual(6);
    expect(new Set(board.map((x) => x.id)).size).toBe(30);
  });
  it('never makes more than six rows, whatever the shares', () => {
    const six = Array.from({ length: 6 }, (_, i) => source(`S${i}`, pack(`s${i}-`, 60), i ? 1 : 40));
    expect(new Set(deal(six).map((x) => x.row)).size).toBe(6);
  });
  it('gathers small subjects into one row so the count is still met', () => {
    const board = deal([source('Odds and ends', pack('small', 30, 15), 20)]);
    expect(board).toHaveLength(20);
    expect(board.map((x) => x.row)).toContain('Odds and ends');
  });
  it('has every level in a round with a question in each row', () => {
    expect(deal([source('Bank', pack('bank', 90, 10), 5)]).map((x) => x.level).sort()).toEqual([1, 1, 2, 2, 3]);
  });
  it('gives one row to a source with one subject, however large its share', () => {
    const board = deal([source('General', pack('general', 90, 1), 20), source('Xmas', pack('xmas', 90, 3), 10)]);
    expect(board.filter((x) => x.id.startsWith('general'))).toHaveLength(20);
    expect(new Set(board.map((x) => x.row)).size).toBe(4);
  });
  it('mixes the subjects within a row at every level', () => {
    const many = Array.from({ length: 150 }, (_, i) => ({ ...q(`m${i}`, 'General', (i % 3) + 1), subject: i < 90 ? 'big' : `s${i % 10}` }));
    const board = deal([source('General', many, 10)]);
    expect(new Set(board.map((x) => x.subject)).size).toBeGreaterThanOrEqual(9);
    expect([1, 2, 3].map((n) => board.filter((x) => x.level === n).length)).toEqual([4, 3, 3]);
  });
  it('never deals a question twice, also when two sources hold it', () => {
    const movies = pack('movie', 20, 1), mix = pack('mix', 20, 1);
    for (let i = 0; i < 50; i++) {
      const board = deal([source('Emojis', [...movies, ...mix], 20), source('Movies', movies, 15), source('Copies', movies.map((x) => ({ ...x, id: `copy-${x.id}` })), 5)]);
      expect(board).toHaveLength(40);
      expect(new Set(board.map((x) => x.text)).size).toBe(40);
    }
  });
  it('gives what there is when a source is short', () => {
    expect(deal([source('Tiny', pack('tiny', 4), 10)])).toHaveLength(4);
    expect(deal([])).toEqual([]);
  });
  it('leaves out levels, pictures, sounds and used questions', () => {
    const all = [q('1'), q('2', 'A', 2), q('3', 'A', 1, { picture: '/p' }), q('4', 'A', 1, { sound: '/s' }), q('5')];
    expect(allowed(all, { levels: [1], pictures: false, sounds: false }, new Set(['5'])).map((x) => x.id)).toEqual(['1']);
  });
});

describe('a tune with one half given', () => {
  const tune = (rules = RULES) => {
    let g = newGame('Test', [q('t', 'Songs', 2, { artist: 'Somebody', clip: { video: 'abcdefghijk', start: 0 } }), q('u', 'Songs', 1)], rules);
    for (const name of ['Ann', 'Ben', 'Cat']) g = join(g, name.toLowerCase(), name);
    g = pick(start(g, () => 0), 'ann', 'Songs', 2, T);
    return tick(tap(g, 'ben', 1, OPEN, OPEN), SETTLED);
  };
  const halved = (rules = RULES) => split(tune(rules), 'song', SETTLED);
  const again = (g: Game, id: string) => tick(tap(g, id, g.turn, g.openAt, g.openAt), g.openAt + SETTLE_MS);

  it('gives half the points and opens the buzzers to the others for the rest, after time to read', () => {
    const g = halved();
    expect(scores(g)).toEqual({ Ann: 0, Ben: 100, Cat: 0 });
    expect(g).toMatchObject({ phase: 'ask', up: null, found: 'song', openAt: SETTLED + STEAL_MS });
    expect(viewOf(g).answer).toBeNull();
    expect(tap(g, 'cat', g.turn, SETTLED + 10, SETTLED + 10)).toBe(g);
    expect(openNow(g, SETTLED + 10).openAt).toBe(SETTLED + 10);
    const open = openNow(g, SETTLED + 10);
    expect(tap(open, 'ben', open.turn, open.openAt, open.openAt)).toBe(open);
    const won = rule(again(open, 'cat'), 'right', open.openAt + 2000);
    expect(scores(won)).toEqual({ Ann: 0, Ben: 100, Cat: 100 });
    expect(won).toMatchObject({ phase: 'pick', picker: 'ben', marks: { ben: 'half', cat: 'half' } });
  });
  it('costs half for missing the half that was left', () => {
    const g = halved({ ...RULES, losePoints: true });
    const missed = rule(again(g, 'cat'), 'wrong', g.openAt + 2000);
    expect(scores(missed)).toEqual({ Ann: 0, Ben: 100, Cat: -100 });
    expect(scores(undo(missed))).toEqual({ Ann: 0, Ben: 100, Cat: 0 });
  });
  it('ends once nobody is left to try, with the first player choosing next', () => {
    let g = halved();
    for (const id of ['cat', 'ann']) g = rule(again(g, id), 'wrong', g.openAt + 2000);
    expect(g).toMatchObject({ phase: 'pick', picker: 'ben' });
    expect(reveal(halved(), SETTLED + 1)).toMatchObject({ phase: 'pick', picker: 'ben' });
  });
  it('is not skipped once a half is won, and the split can be taken back', () => {
    const g = halved();
    expect(drop(g)).toBe(g);
    const back = undo(g);
    expect(back).toMatchObject({ phase: 'ask', up: 'ben', found: null });
    expect(scores(back)).toEqual({ Ann: 0, Ben: 0, Cat: 0 });
  });
});

describe('taking a ruling back', () => {
  it('puts the player up again with the points as they were, while the answer is still hidden', () => {
    const missed = rule(buzzed(['ben'], { ...RULES, losePoints: true }), 'wrong', SETTLED);
    expect(scores(missed).Ben).toBe(-300);
    const back = undo(missed);
    expect(back).toMatchObject({ phase: 'ask', up: 'ben', marks: {}, turn: missed.turn + 1 });
    expect(scores(back).Ben).toBe(0);
    expect(scores(rule(back, 'right', SETTLED + 1)).Ben).toBe(300);
  });
  it('only marks again once the answer has been shown', () => {
    const done = rule(buzzed(['ben']), 'right', SETTLED);
    const back = undo(done);
    expect(back).toMatchObject({ phase: 'judge', up: 'ben', boardAt: 0 });
    expect(scores(back).Ben).toBe(0);
    expect(scores(rule(back, 'wrong', SETTLED + 1)).Ben).toBe(0);
  });
  it('is gone once the next question is chosen or the player is removed', () => {
    const done = rule(buzzed(['ben']), 'right', SETTLED);
    const next = pick(done, done.picker, 'History', 1, SETTLED + 1);
    expect(undo(next)).toBe(next);
    const without = remove(done, 'ben', SETTLED + 1);
    expect(undo(without)).toBe(without);
  });
  it('is never needed to put points right by hand', () => {
    expect(scores(adjust(started(), 'cat', 100)).Cat).toBe(100);
  });
});

describe('sitting a question out', () => {
  it('stops the buzzer for that player only, until the next question', () => {
    const g = sitOut(asked(), 'ann', OPEN);
    expect(tap(g, 'ann', 1, OPEN, OPEN)).toBe(g);
    expect(viewOf(g).buzzers).toMatchObject({ ann: 'sat', ben: 'ready' });
    expect(tap(g, 'ben', 1, OPEN, OPEN)).not.toBe(g);
    const done = reveal(g, OPEN + 1);
    expect(viewOf(pick(done, done.picker, 'History', 1, OPEN + 2)).buzzers.ann).toBe('ready');
  });
  it('shows the answer once everyone else has missed', () => {
    let g = sitOut(asked(), 'ann', OPEN);
    for (const id of ['ben', 'cat', 'dan']) g = rule(tick(tap(g, id, g.turn, g.openAt, g.openAt), g.openAt + SETTLE_MS), 'wrong', g.openAt + SETTLE_MS);
    expect(g.phase).toBe('pick');
  });
});

describe('players taking turns as judge', () => {
  const judged = () => started({ ...RULES, judging: true } as typeof RULES);
  const up = (g: Game) => pick(g, g.picker, 'History', 1, T);

  it('picks someone other than the one choosing, who then cannot buzz and is not shown the answer by the screens', () => {
    const g = up(judged());
    expect(g).toMatchObject({ judge: 'ben', out: ['ben'] });
    expect(tap(g, 'ben', 1, OPEN, OPEN)).toBe(g);
    expect(viewOf(g).buzzers.ben).toBe('judge');
    expect(JSON.stringify(viewOf(g))).not.toContain('SECRET');
  });
  it('takes turns, and leaves out who was left out or is not connected', () => {
    let g = up(judged());
    g = reveal(g, SETTLED);
    g = pick(g, g.picker, 'History', 2, T);
    expect(g.judge).toBe('ann');
    const without = up(mayJudge(judged(), 'ben', false));
    expect(without.judge).toBe('cat');
    expect(pick(judged(), 'ann', 'History', 1, T, ['ben']).judge).toBe('cat');
  });
  it('alternates two players, even when one of them keeps choosing', () => {
    const two = newGame('', [q('a'), q('b', 'History', 2), q('c', 'History', 3)], { ...RULES, judging: true });
    let g = start(join(join(two, 'ann', 'Ann'), 'ben', 'Ben'), () => 0);
    const judges: (string | null)[] = [];
    for (const level of [1, 2, 3]) {
      g = pick({ ...g, phase: 'pick' }, g.picker, 'History', level, T);
      judges.push(g.judge);
      g = reveal(g, SETTLED);
      g = { ...g, picker: 'ann' };
    }
    expect(judges).toEqual(['ann', 'ben', 'ann']);
  });
  it('has no judge when the setting is off, when one plays alone, or for a closest guess', () => {
    expect(up(started()).judge).toBeNull();
    const alone = start(join(newGame('', [q('a')], { ...RULES, judging: true }), 'ann', 'Ann'));
    expect(up(alone).judge).toBeNull();
    const closest = newGame('', [q('n', 'History', 1, { closest: { number: 5, unit: 'x' } })], { ...RULES, judging: true });
    expect(up(start(join(join(closest, 'ann', 'Ann'), 'ben', 'Ben'), () => 0)).judge).toBeNull();
  });
  it('gives the others a second chance after a miss', () => {
    let g = tick(tap(up(judged()), 'ann', 1, OPEN, OPEN), SETTLED);
    g = rule(g, 'wrong', SETTLED);
    expect(g).toMatchObject({ phase: 'ask', up: null, judge: 'ben' });
    expect(viewOf(g)).toMatchObject({ undo: true, answer: null });
    g = tap(g, 'cat', g.turn, SETTLED + REOPEN_MS, SETTLED + REOPEN_MS);
    expect(tick(g, SETTLED + REOPEN_MS + SETTLE_MS).up).toBe('cat');
  });
  it('lets the host rule instead, and loses the judge who is removed', () => {
    const g = up(judged());
    expect(takeOver(g)).toMatchObject({ judge: null, out: ['ben'] });
    expect(remove(g, 'ben', T).judge).toBeNull();
  });
});

describe('a game master who was playing', () => {
  it('can leave the game before it starts, and come back', () => {
    const lobby = join(join(newGame('G', [], { losePoints: false, answerMs: 5000 }), 'host', 'Hal'), 'ann', 'Ann');
    const out = remove(lobby, 'host', 0);
    expect(out.players.map((p) => p.id)).toEqual(['ann']);
    expect(join(out, 'host', 'Hal').players.map((p) => p.id)).toEqual(['ann', 'host']);
  });
});

describe('the history of a game', () => {
  const titles = (g: Game) => historyLines(g.log ?? []).map((l) => [l.title, l.points, l.answer ?? null]);
  it('gives a right answer with its points', () => {
    const g = rule(buzzed(['ben']), 'right', SETTLED);
    expect(titles(g)).toEqual([['Ben got it', 300, 'SECRET-c']]);
  });
  it('says nothing of an answer while the question is still open', () => {
    const g = rule(buzzed(['ben']), 'wrong', SETTLED);
    expect(titles(g)).toEqual([['Ben missed', 0, null]]);
    expect(JSON.stringify(g.log)).not.toContain('SECRET');
    expect(JSON.stringify(viewOf(g))).not.toContain('"log"');
  });
  it('tells when nobody got it', () => {
    expect(titles(reveal(asked(), OPEN))).toEqual([['Nobody got it', 0, 'SECRET-c']]);
  });
  it('lists what the game master changes, newest first', () => {
    let g = rule(buzzed(['ben']), 'right', SETTLED);
    g = adjust(g, 'ann', 50);
    g = correct(g, 'ben', 'wrong', SETTLED);
    g = remove(g, 'dan', SETTLED);
    expect(titles(g).slice(0, 3)).toEqual([['Dan was removed', 0, null], ['Ben: changed to missed', -300, null], ['Changed by hand: Ann', 50, null]]);
  });
  it('shows a ruling that was taken back, and keeps rounds apart', () => {
    let g = rule(buzzed(['ben']), 'wrong', SETTLED);
    g = undo(g);
    expect(titles(g)[0]).toEqual(['Ruling on Ben taken back', 0, null]);
    const next = keepHistory(g, newGame('', [q('c')], RULES, g.players));
    expect(titles(next)[0]).toEqual(['Round 2', 0, null]);
    expect(next.players.map((p) => p.score)).toEqual([0, 0, 0, 0]);
  });
  it('adds nothing for someone who is not in the game', () => {
    const g = started();
    expect(adjust(g, 'nobody', 10)).toBe(g);
  });
});

describe('a question made up out loud', () => {
  let made = 0;
  const board = () => outLoud(1, () => String(++made));
  const dealt = (judging: boolean) => {
    let g = newGame('t', board(), { losePoints: false, answerMs: 0, judging });
    for (const [id, name] of [['host', 'Hal'], ['a', 'Ann'], ['b', 'Ben']]) g = join(g, id, name);
    return start(g, () => 0);
  };
  const up = (g: Game) => pick(g, g.picker, OUT_LOUD_TITLE, 1, 1000, [], 'host');

  it('keeps the buzzers shut until they are opened, and the game master out', () => {
    let g = up(dealt(false));
    expect(g.out).toEqual(['host']);
    const later = g.showAt + 60_000;
    expect(tap(g, 'a', g.turn, later, later)).toBe(g);
    g = openNow(g, later);
    expect(tap(g, 'a', g.turn, later, later).taps).toHaveLength(1);
    expect(tap(g, 'host', g.turn, later, later)).toBe(g);
  });

  it('has the judge of the turn ask it, and lets the game master buzz', () => {
    const g = up(dealt(true));
    expect(g.judge).not.toBeNull();
    expect(g.out).toEqual([g.judge]);
  });

  it('is scored like any other, with nothing written in the history', () => {
    let g = openNow(up(dealt(false)), 10_000);
    g = tick(tap(g, 'a', g.turn, 10_100, 10_100), 11_000);
    g = rule(g, 'right', 12_000);
    expect(g.players.find((p) => p.id === 'a')!.score).toBe(100);
    expect(g.log!.find((e) => e.kind === 'shown')).toMatchObject({ text: '', answer: '' });
    expect(viewOf(g).question).toMatchObject({ own: true });
  });

  it('is dealt as often as it is asked for, though every one reads the same', () => {
    expect(deal([{ title: OUT_LOUD_TITLE, count: 5, questions: outLoud(5, () => String(++made)) }])).toHaveLength(5);
  });
});
