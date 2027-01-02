// The rules of a hosted buzzer game, as pure functions. One device (the host's) holds a Game and
// applies these; every other device only ever receives viewOf(game), which leaves the answer out
// until it is shown.

/** A few seconds of a YouTube video, from `start`. */
export interface Clip { video: string; start: number }

export interface Question {
  id: string;
  /** The board row this question sits in. */
  row: string;
  /** Known for a question from the shared bank, so that a row of many subjects gets a mix of them. */
  subject?: string;
  /** 1 easy, 2 medium, 3 hard */
  level: number;
  text: string;
  answer: string;
  also: string[];
  note: string;
  /** A file on this site ("/...") or one kept on the server ("media:<id>"), or null. */
  picture: string | null;
  pictureAlt: string;
  sound: string | null;
  /** Played on the host's device only, by YouTube's player. The others are told that there is a tune, and never which video, because it gives the title away. */
  clip?: Clip;
  /** Made up by whoever judges it and said out loud, so that nothing is written here and the buzzers wait until they are opened. */
  own?: boolean;
  /** Who plays the tune. Naming only the song, or only the artist, is worth half. */
  artist?: string;
  credit: string;
  /** Set when everyone types a number instead of buzzing, and the closest to `number` wins. `unit` is what is counted, such as "people", or "year". */
  closest?: { number: number; unit: string };
}

export interface Player { id: string; name: string; score: number }
/** `at` is when the buzzer was pressed, on the host's clock. */
export interface Tap { id: string; at: number }
/** `n` grows with each guess a phone sends, so that the last one counts whatever order they arrive in. */
export interface Guess { value: number; n: number }
/** `off` is how far a guess was from the number. */
export interface Result { id: string; value: number; off: number }
/** How a player's go at a question ended. Only the host decides that. */
export type Mark = 'right' | 'half' | 'wrong';
/** The two things a tune can be worth half for. */
export type Part = 'song' | 'artist';
/** What a player's buzzer is doing. `beaten` pressed after someone else, `sat` sits this question out, `idle` has nothing to press for. */
export type BuzzerState = 'ready' | 'buzzed' | 'first' | 'beaten' | Mark | 'sat' | 'judge' | 'away' | 'idle';
/** public/tv.js has the same words. */
export const BUZZER_WORDS: Record<BuzzerState, string> = { ready: 'Ready', buzzed: 'Buzzed', first: 'Buzzed first', beaten: 'Too late', right: 'Right', half: 'Half right', wrong: 'Missed', sat: 'Sitting out', judge: 'Judge', away: 'Offline', idle: '' };
/** The same for a closest guess, where they differ. public/tv.js has these too. */
const GUESS_WORDS: Partial<Record<BuzzerState, string>> = { ready: 'Guessing', buzzed: 'Guess is in', right: 'Closest', wrong: '' };
export type Phase = 'lobby' | 'pick' | 'ask' | 'judge' | 'over';

/** What is the same on the host's device and in what everyone is sent. */
interface Shared {
  title: string;
  /** In `ask` the question is up, in `judge` its answer is shown and being marked (or everyone's guesses are), in `pick` someone is choosing. */
  phase: Phase;
  players: Player[];
  /** Whose turn it is to choose from the board. */
  picker: string | null;
  /** How long a player has to answer after buzzing first. 0 for no limit. */
  answerMs: number;
  /** Whether a wrong answer costs what the question is worth. */
  losePoints: boolean;
  /** Questions asked so far, counting the one that is up. */
  asked: number;
  /** Counts how often the buzzers have opened, so a press from before they reopened is ignored. */
  turn: number;
  /** When every screen shows the question, and when the buzzers work, on the host's clock. */
  showAt: number;
  openAt: number;
  /** Who buzzed first and is answering. */
  up: string | null;
  /** When the screens say their time is up, which decides nothing. Null with nobody up, or no limit. */
  dueAt: number | null;
  /** Until when the screens show who got the question instead of the board, on the host's clock. */
  boardAt: number;
  /** Everyone who has had a go at this question. They cannot buzz for it again. */
  marks: Record<string, Mark>;
  /** The half of a tune that someone has already given. The buzzers open again for the other half. */
  found: Part | null;
  /** Who had their go after that, when only half the points were left to win or lose. */
  late: string[];
  /** Who sits this question out, such as a game master who has looked at the answer. */
  out: string[];
  /** Whether players take turns as judge, so that nobody has to be game master all night. */
  judging: boolean;
  /** Who rules on the question that is up. Their phone has the answer, and they sit it out. Null when the host rules. */
  judge: string | null;
  /** Everyone who pressed for this turn too, but not first. */
  beaten: string[];
  /** How many times the sound has been asked for. */
  plays: number;
  /** Whether the TV leaves out the game's own sounds. A question's sound still plays. */
  quiet: boolean;
}

/** How things stood before the host's last ruling, so that it can be taken back. */
export interface Ruling { id: string; marks: Record<string, Mark>; found: Part | null; late: string[] }

/**
 * One line of a game's history. `question` is its id. What a question asks and answers is only written once the answer
 * has been shown, because the game master may be playing and reads the history on their own phone.
 */
export type Entry =
  | { kind: 'shown'; question: string; row: string; level: number; text: string; answer: string }
  | { kind: 'mark'; question: string; row: string; level: number; id: string; name: string; mark: Mark; points: number }
  | { kind: 'undo'; question: string; row: string; level: number; id: string; name: string; points: number }
  | { kind: 'adjust'; id: string; name: string; points: number }
  | { kind: 'removed'; id: string; name: string; score: number }
  | { kind: 'dropped'; question: string; row: string; level: number }
  | { kind: 'round' };
/** Enough for many rounds, and small enough to keep on the phone. */
export const MOST_HISTORY = 600;
const noted = (g: Game, entry: Entry): Entry[] => [...(g.log ?? []), entry].slice(-MOST_HISTORY);

function answerOf(q: Question): string {
  if (q.closest) return q.closest.unit === 'year' ? String(q.closest.number) : `${q.closest.number.toLocaleString('en-US')} ${q.closest.unit}`;
  return q.artist ? `${q.answer} by ${q.artist}` : q.answer;
}

/** Carries the history into the game dealt next, with a line between rounds that were played. */
export function keepHistory(from: Game, to: Game): Game {
  const log = from.log ?? [];
  return { ...to, log: from.phase === 'lobby' || !log.length ? log : noted(from, { kind: 'round' }) };
}

export interface Game extends Shared {
  /** What has happened, oldest first. A game saved before there was a history has none. */
  log?: Entry[];
  /** The ruling that can still be taken back: the last one on the question that is up or just ended. */
  ruled: Ruling | null;
  /** The question, by its number, that each player last judged. */
  judgedAt: Record<string, number>;
  /** Players who are never asked to judge. */
  noJudge: string[];
  /** Who chose the question that is up. */
  chooser: string | null;
  /** Questions still on the board. */
  board: Question[];
  /** Row names in the order they are shown, fixed for the whole game. */
  rows: string[];
  question: Question | null;
  taps: Tap[];
  /** When the first of the taps collected so far is announced. Null when none have come in. */
  settleAt: number | null;
  /** What each player typed for a closest guess. */
  guesses: Record<string, Guess>;
}

/** What the other devices are sent. */
export interface View extends Shared {
  /** How many questions of each level are left in each row. */
  board: { row: string; left: number[] }[];
  total: number;
  question: Pick<Question, 'row' | 'level' | 'text' | 'picture' | 'pictureAlt' | 'sound'> & { /** Null for a question to buzz for. */ unit: string | null; /** Asked out loud. */ own: boolean; /** A song plays on the host's phone. */ tune: boolean; /** The song and the artist each count. */ both: boolean } | null;
  /** Everyone whose press has arrived, so a phone knows to stop sending it. */
  heard: string[];
  buzzers: Record<string, BuzzerState>;
  answer: Pick<Question, 'answer' | 'also' | 'note' | 'credit'> | null;
  /** The `n` of each player's guess, so a phone knows which of its guesses arrived. */
  guessed: Record<string, number>;
  /** Everyone's guess, the closest first. Null until the answer is shown. */
  results: Result[] | null;
  /** Whether the last ruling can be taken back now. */
  undo: boolean;
}

/** What the game is called on screen. */
export const GAME_NAME = 'Fast Hands';
export const MAX_PLAYERS = 16;
export const MAX_ROWS = 6;
/** The opening time of buzzers that wait to be opened by hand. */
export const NOT_OPEN = 8.64e15;
/** How long taps are collected after the first one arrives, so a slower connection is not beaten by a faster one. */
export const SETTLE_MS = 800;
/** Time to read who got half of a tune before the buzzers open for the rest. The host can open them sooner. */
export const STEAL_MS = 5000;
/** The most a tap can be dated back from when it arrived. */
export const MAX_CREDIT_MS = 2000;
/** The wait between a question being chosen and it opening, so every screen has it (and its picture or sound) in time. */
export const LEAD_MS = 2500;
export const MEDIA_LEAD_MS = 3500;
/** The wait before the buzzers open again after a miss, on every phone at once. Who missed stays on the screen after it. */
export const REOPEN_MS = 1500;
/** How long the screens show how a question ended before the board comes back: this, or longer for an answer that takes longer to read. The host can go on sooner. */
export const READ_MS = 7000;
export const MOST_READ_MS = 15_000;
export function readMs(q: Question | null): number {
  const letters = q ? [q.answer, ...q.also.slice(0, 4), q.note].join(' ').length : 0;
  return Math.min(MOST_READ_MS, Math.max(READ_MS, 3000 + letters * 70));
}

/** The most digits a guess can have. Every such number is exact in JavaScript. */
export const MAX_DIGITS = 15;

export const pointsFor = (level: number) => level * 100;
/** What a mark earns, or 0 for a miss. */
export const earned = (mark: Mark | undefined, level: number) => (mark === 'right' ? 1 : mark === 'half' ? 0.5 : 0) * pointsFor(level);
export const wordFor = (v: View, id: string) => (v.question?.unit && v.phase !== 'over' ? GUESS_WORDS[v.buzzers[id]] : undefined) ?? BUZZER_WORDS[v.buzzers[id]];

/** A name fit to show: single spaces, at most 16 characters, or '' when nothing is left. */
export const cleanName = (name: string) => name.replace(/\s+/g, ' ').trim().slice(0, 16).trim();

/** Another round goes on from the last one's `turn`, so that a phone never takes a new question for one it pressed for. */
export function newGame(title: string, questions: Question[], rules: Pick<Game, 'losePoints' | 'answerMs'> & Partial<Pick<Game, 'judging' | 'noJudge'>>, players: Player[] = [], turn = 0): Game {
  return {
    title, judging: false, noJudge: [], ...rules, judge: null, judgedAt: {}, phase: 'lobby', players: players.map((p) => ({ ...p, score: 0 })), picker: null, chooser: null,
    board: questions, rows: [...new Set(questions.map((q) => q.row))], asked: 0, question: null,
    turn, showAt: 0, openAt: 0, boardAt: 0, up: null, dueAt: null, marks: {}, found: null, late: [], out: [], ruled: null, beaten: [], plays: 0, quiet: false, taps: [], settleAt: null, guesses: {}, log: [],
  };
}

/** Adds a player, or renames one already in. A name in use gets a number after it. */
export function join(g: Game, id: string, rawName: string): Game {
  const base = cleanName(rawName);
  const known = g.players.find((p) => p.id === id);
  if (!base || (known && known.name === base) || (!known && g.players.length >= MAX_PLAYERS)) return g;
  const taken = new Set(g.players.filter((p) => p.id !== id).map((p) => p.name.toLowerCase()));
  let name = base;
  for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${base.slice(0, 13)} ${n}`;
  if (known) return known.name === name ? g : { ...g, players: g.players.map((p) => (p.id === id ? { ...p, name } : p)) };
  // Someone has to choose, also after everyone was removed.
  return { ...g, picker: g.phase === 'lobby' ? null : g.picker ?? id, players: [...g.players, { id, name, score: 0 }] };
}

function playerAfter(g: Game, id: string | null): string | null {
  const i = g.players.findIndex((p) => p.id === id);
  return g.players.length ? g.players[(i + 1) % g.players.length].id : null;
}

export function remove(g: Game, id: string, now: number): Game {
  const next = playerAfter(g, id);
  const base = g.up === id ? endGo(g, now) : g;
  const gone = base.players.find((p) => p.id === id);
  const log = gone ? noted(base, { kind: 'removed', id, name: gone.name, score: gone.score }) : base.log;
  const { [id]: _, ...marks } = base.marks;
  const { [id]: __, ...guesses } = base.guesses;
  const taps = base.taps.filter((t) => t.id !== id);
  const others = (ids: string[]) => ids.filter((p) => p !== id);
  let ruled = base.ruled;
  if (ruled) {
    const { [id]: ___, ...before } = ruled.marks;
    ruled = ruled.id === id ? null : { ...ruled, marks: before, late: others(ruled.late) };
  }
  return goOn({
    ...base, log, marks, guesses, taps, ruled, late: others(base.late), out: others(base.out), beaten: others(base.beaten), settleAt: taps.length ? base.settleAt : null, players: g.players.filter((p) => p.id !== id),
    judge: base.judge === id ? null : base.judge, noJudge: others(base.noJudge),
    picker: base.picker !== id ? base.picker : next === id ? null : next,
  }, now);
}

export function start(g: Game, random: () => number = Math.random): Game {
  if (g.phase !== 'lobby' || !g.players.length) return g;
  return { ...g, phase: 'pick', taps: [], picker: g.players[Math.floor(random() * g.players.length)].id };
}

/**
 * Who judges the next question when players take turns: of those who can, whoever has waited longest. The one
 * choosing is only asked when there is no other or when just two can. Nobody is, when fewer than two are playing.
 */
function nextJudge(g: Game, away: string[]): string | null {
  if (!g.judging || g.players.length < 2) return null;
  const can = g.players.filter((p) => !g.noJudge.includes(p.id) && !away.includes(p.id));
  const others = can.filter((p) => p.id !== g.picker);
  const since = (id: string) => g.judgedAt[id] ?? 0;
  // Two simply alternate, or the one who keeps answering, and so choosing, would never judge.
  return (others.length && can.length > 2 ? others : can).reduce<string | null>((best, p) => (best === null || since(p.id) < since(best) ? p.id : best), null);
}

/**
 * Puts the next question of that row and level up. Refused when the cell is empty, or when it is not the turn of
 * `by` to choose. `away` are the players not connected, who are not asked to judge. `host` is the player on the
 * game master's own phone, who sits out a question that they make up themselves.
 */
export function pick(g: Game, by: string | null, row: string, level: number, now: number, away: string[] = [], host: string | null = null): Game {
  const question = g.phase === 'pick' && by !== null && by === g.picker ? g.board.find((q) => q.row === row && q.level === level) : undefined;
  if (!question) return g;
  const showAt = now + (question.picture || question.sound ? MEDIA_LEAD_MS : LEAD_MS);
  // A closest guess scores itself.
  const judge = question.closest ? null : nextJudge(g, away);
  const asker = judge ?? (question.own ? g.players.find((p) => p.id === host)?.id ?? null : null);
  return {
    ...g, judge, judgedAt: judge ? { ...g.judgedAt, [judge]: g.asked + 1 } : g.judgedAt, phase: 'ask', question, board: g.board.filter((q) => q !== question), asked: g.asked + 1, chooser: g.picker,
    turn: g.turn + 1, showAt, openAt: question.own ? NOT_OPEN : showAt, boardAt: 0, up: null, dueAt: null, marks: {}, found: null, late: [], out: asker ? [asker] : [], ruled: null, beaten: [], plays: 0, taps: [], settleAt: null, guesses: {},
  };
}

/** Records a press. `at` is the phone's own estimate on the host's clock, kept within what is possible. */
export function tap(g: Game, id: string, turn: number, at: number, now: number): Game {
  // A practice press before the game, which only shows that this buzzer gets through.
  if (g.phase === 'lobby') return g.players.some((p) => p.id === id) && !g.taps.some((t) => t.id === id) ? { ...g, taps: [...g.taps, { id, at: now }] } : g;
  if (g.phase !== 'ask' || g.question?.closest || g.up === id || turn !== g.turn || now < g.openAt || !Number.isFinite(at)) return g;
  if (g.marks[id] || g.out.includes(id) || !g.players.some((p) => p.id === id) || g.taps.some((t) => t.id === id) || g.beaten.includes(id)) return g;
  if (g.up) return { ...g, beaten: [...g.beaten, id] };
  const when = Math.min(now, Math.max(at, g.openAt, now - MAX_CREDIT_MS));
  return { ...g, taps: [...g.taps, { id, at: when }], settleAt: g.settleAt ?? now + SETTLE_MS };
}

/** Records a closest guess, or replaces the player's earlier one. */
export function guess(g: Game, id: string, turn: number, value: number, n: number, now: number): Game {
  if (g.phase !== 'ask' || !g.question?.closest || turn !== g.turn || now < g.openAt || g.out.includes(id) || !g.players.some((p) => p.id === id)) return g;
  if (!Number.isInteger(value) || value < 0 || value >= 10 ** MAX_DIGITS || !(n > (g.guesses[id]?.n ?? 0))) return g;
  return { ...g, guesses: { ...g.guesses, [id]: { value, n } } };
}

/** Every guess, the closest first. */
function resultsOf(g: Game): Result[] {
  const { number } = g.question!.closest!;
  return Object.entries(g.guesses).map(([id, { value }]) => ({ id, value, off: Math.abs(value - number) })).sort((a, b) => a.off - b.off);
}

/** Lets time pass: announces who buzzed first. */
export function tick(g: Game, now: number): Game {
  if (g.phase !== 'ask') return g;
  if (g.settleAt === null || now < g.settleAt) return g;
  const first = g.taps.reduce((a, b) => (b.at < a.at ? b : a));
  return { ...g, up: first.id, dueAt: g.answerMs ? now + g.answerMs : null, beaten: g.taps.filter((t) => t !== first).map((t) => t.id), taps: [], settleAt: null };
}
/** When tick has something to do next. */
export const deadline = (g: Game) => (g.phase === 'ask' ? g.settleAt : null);

/** Shows the answer once everyone here has missed, so that the game never waits for a press that cannot come. */
function goOn(g: Game, now: number, away: string[] = []): Game {
  const tried = Object.keys(g.marks).length > 0 || g.found !== null;
  const stuck = g.phase === 'ask' && !g.up && !g.taps.length && tried && g.players.every((p) => g.marks[p.id] || g.out.includes(p.id) || away.includes(p.id));
  return stuck ? reveal(g, now) : g;
}

/** Marks whoever is up wrong before the answer is shown, and opens the buzzers again for everyone still in. */
export function endGo(g: Game, now: number, away: string[] = []): Game {
  if (!g.up) return g;
  const next = setMark(g, g.up, 'wrong');
  return g.phase === 'ask' ? goOn({ ...next, up: null, dueAt: null, beaten: [], turn: g.turn + 1, openAt: now + REOPEN_MS }, now, away) : { ...next, phase: 'pick', up: null };
}

/** Shows the answer. With nobody up there is nothing to mark, so the board comes back once it has been read. The closest guess is marked right, and so is one just as close. */
export function reveal(g: Game, now: number): Game {
  if (g.phase !== 'ask') return g;
  const q = g.question;
  const log = q ? noted(g, { kind: 'shown', question: q.id, row: q.row, level: q.level, text: q.own ? '' : q.text, answer: answerOf(q) }) : g.log;
  if (q?.closest) {
    const results = resultsOf(g);
    return results.reduce<Game>((x, r) => setMark(x, r.id, r.off === results[0].off ? 'right' : 'wrong'), { ...g, log, phase: 'judge', picker: playerAfter(g, g.chooser), boardAt: results.length ? now + readMs(g.question) : 0 });
  }
  const done: Game = { ...g, log, taps: [], settleAt: null, dueAt: null, picker: nextPicker(g) };
  return g.up ? { ...done, phase: 'judge' } : { ...done, phase: 'pick', boardAt: now + readMs(g.question) };
}

/** Marks the player who is up, now that the answer is shown. */
export function judge(g: Game, mark: Mark, now: number): Game {
  if (g.phase !== 'judge' || !g.up) return g;
  return { ...correct(g, g.up, mark, now), phase: 'pick', up: null };
}

/** Sets a mark, and has every screen show how the question ended now. With the closest guess taken from someone there is nothing to show until it is given to someone else. */
export function correct(g: Game, id: string, mark: Mark, now: number): Game {
  // A mark put right by hand stands, so the last ruling can no longer be taken back over it.
  return { ...setMark(g, id, mark), ruled: null, boardAt: mark === 'wrong' && g.question?.closest ? 0 : now + readMs(g.question) };
}
/** Stops showing how the question ended. */
export const skip = (g: Game): Game => (g.boardAt ? { ...g, boardAt: 0 } : g);

/** Goes back to the board once everyone has seen the guesses. */
export const toBoard = (g: Game): Game => (g.phase === 'judge' && !g.up ? { ...g, phase: 'pick', boardAt: 0 } : g);

/** What a mark has done to a player's score. A guess that was not the closest costs nothing. */
const worth = (g: Game, id: string, mark: Mark | undefined) => {
  const level = g.question?.level ?? 0;
  return mark === 'wrong' && g.losePoints && !g.question?.closest ? -pointsFor(level) * (g.late.includes(id) ? 0.5 : 1) : earned(mark, level);
};

/** Whoever was right, or first half right, chooses next; with nobody right it is the player after the one who chose. */
function nextPicker(g: Game): string | null {
  const by = (mark: Mark) => Object.keys(g.marks).find((k) => g.marks[k] === mark);
  return by('right') ?? by('half') ?? playerAfter(g, g.chooser);
}

/**
 * Sets or changes how a player's go ended, and their score with it. Works until the next question is
 * chosen, so a wrong tap can be put right, or an answer that came at the last moment accepted. Someone
 * who went for the second half of a tune can only win that half.
 */
export function setMark(g: Game, id: string, mark: Mark): Game {
  const player = g.players.find((p) => p.id === id);
  if (!player || !g.question) return g;
  const next: Game = { ...g, late: g.found && !g.marks[id] ? [...g.late, id] : g.late };
  const given: Mark = mark === 'right' && next.late.includes(id) ? 'half' : mark;
  const by = worth(next, id, given) - worth(next, id, g.marks[id]);
  const { id: question, row, level, closest } = g.question;
  // A closest guess marks everyone else wrong, which is not worth a line each.
  const news = given !== g.marks[id] && !(closest && given === 'wrong' && g.marks[id] !== 'right');
  const log = news ? noted(g, { kind: 'mark', question, row, level, id, name: player.name, mark: given, points: by }) : g.log;
  const marked: Game = { ...next, log, marks: { ...g.marks, [id]: given }, players: g.players.map((p) => (p.id === id ? { ...p, score: p.score + by } : p)) };
  return { ...marked, picker: nextPicker(marked) };
}

const before = (g: Game, id: string): Ruling => ({ id, marks: g.marks, found: g.found, late: g.late });

/** The host's ruling on whoever is up. A miss opens the buzzers again; anything else shows the answer. */
export function rule(g: Game, mark: Mark, now: number, away: string[] = []): Game {
  if (!g.up || (g.phase !== 'ask' && g.phase !== 'judge')) return g;
  const next = g.phase === 'judge' ? judge(g, mark, now) : mark === 'wrong' ? endGo(g, now, away) : judge(reveal(g, now), mark, now);
  return next === g ? g : { ...next, ruled: before(g, g.up) };
}

/** The player who is up gave one half of a tune. They get its points, and the others can buzz for the other half. */
export function split(g: Game, part: Part, now: number, away: string[] = []): Game {
  if (g.phase !== 'ask' || !g.up || !g.question?.artist || g.found) return g;
  return goOn({ ...setMark(g, g.up, 'half'), found: part, up: null, dueAt: null, beaten: [], turn: g.turn + 1, openAt: now + STEAL_MS, ruled: before(g, g.up) }, now, away);
}

/** Opens the buzzers before the time to read is over. */
export const openNow = (g: Game, now: number): Game => (g.phase === 'ask' && !g.up && now >= g.showAt && now < g.openAt ? { ...g, openAt: now } : g);

/**
 * Takes back the last ruling: the player is up again with their points as they were. Once the answer has
 * been shown it stays shown, and they are only marked again.
 */
export function undo(g: Game): Game {
  const r = g.ruled;
  if (!r || g.up || !g.question || (g.phase !== 'ask' && g.phase !== 'pick') || !g.players.some((p) => p.id === r.id)) return g;
  const was: Game = { ...g, late: r.late };
  const { id: question, row, level } = g.question;
  const name = g.players.find((p) => p.id === r.id)!.name;
  const log = noted(g, { kind: 'undo', question, row, level, id: r.id, name, points: worth(was, r.id, r.marks[r.id]) - worth(g, r.id, g.marks[r.id]) });
  return {
    ...was, log, phase: g.phase === 'ask' ? 'ask' : 'judge', marks: r.marks, found: r.found, ruled: null, up: r.id, dueAt: null, beaten: [], taps: [], settleAt: null, boardAt: 0, turn: g.turn + 1,
    players: g.players.map((p) => ({ ...p, score: p.score - worth(g, p.id, g.marks[p.id]) + worth(was, p.id, r.marks[p.id]) })), picker: playerAfter(g, g.chooser),
  };
}

/** Gives or takes points by hand, for anything the buttons cannot put right. */
export function adjust(g: Game, id: string, by: number): Game {
  const player = g.players.find((p) => p.id === id);
  return player ? { ...g, log: noted(g, { kind: 'adjust', id, name: player.name, points: by }), players: g.players.map((p) => (p === player ? { ...p, score: p.score + by } : p)) } : g;
}

/** Takes a player out of the question that is up, such as a game master about to look at the answer. Someone who has had their go stays as they are. */
export function sitOut(g: Game, id: string, now: number): Game {
  if (g.phase !== 'ask' || g.up === id || g.marks[id] || g.guesses[id] || g.out.includes(id) || !g.players.some((p) => p.id === id)) return g;
  const taps = g.taps.filter((t) => t.id !== id);
  return goOn({ ...g, out: [...g.out, id], taps, beaten: g.beaten.filter((p) => p !== id), settleAt: taps.length ? g.settleAt : null }, now);
}

/** The host rules on this question after all, such as when the judge's phone has gone. Whoever was judging has seen the answer and stays out. */
export const takeOver = (g: Game): Game => (g.judge ? { ...g, judge: null } : g);
/** Leaves a player out of judging, or lets them again. The question that is up stays as it is. */
export const mayJudge = (g: Game, id: string, may: boolean): Game => ({ ...g, noJudge: may ? g.noJudge.filter((p) => p !== id) : [...g.noJudge.filter((p) => p !== id), id] });

/** Takes a question that cannot be played off the board, as if it had never been chosen. Whoever chose it chooses again. */
export function drop(g: Game): Game {
  if (g.phase !== 'ask' || g.up || g.found) return g;
  // Only worth a line when points went back.
  const log = g.question && Object.keys(g.marks).length ? noted(g, { kind: 'dropped', question: g.question.id, row: g.question.row, level: g.question.level }) : g.log;
  return { ...g, log, phase: 'pick', question: null, asked: g.asked - 1, picker: g.players.some((p) => p.id === g.chooser) ? g.chooser : playerAfter(g, g.chooser), players: g.players.map((p) => ({ ...p, score: p.score - worth(g, p.id, g.marks[p.id]) })), marks: {}, late: [], out: [], ruled: null, beaten: [], taps: [], settleAt: null, guesses: {}, boardAt: 0, judge: null };
}

export const playSound = (g: Game): Game => (g.question?.sound ? { ...g, plays: g.plays + 1 } : g);

export const hush = (g: Game, quiet: boolean): Game => ({ ...g, quiet });

export const finish = (g: Game): Game => ({ ...g, phase: 'over', up: null });
/** The final scores were shown too soon. */
export const playOn = (g: Game): Game => ({ ...g, phase: 'pick' });

function buzzerOf(g: Game, id: string, away: boolean): BuzzerState {
  if (g.phase === 'over') return 'idle';
  if (g.judge === id) return away ? 'away' : 'judge';
  if (g.up === id) return 'first';
  if (g.marks[id]) return g.marks[id];
  if (g.out.includes(id)) return 'sat';
  if (g.guesses[id] && g.phase === 'ask') return 'buzzed';
  if (g.beaten.includes(id)) return 'beaten';
  if (g.taps.some((t) => t.id === id)) return 'buzzed';
  if (away) return 'away';
  return g.phase === 'ask' || g.phase === 'lobby' ? 'ready' : 'idle';
}

/** What everyone else may see now. The answer is in it only once it has been shown. `away` are the players not connected. */
export function viewOf(g: Game, away: string[] = []): View {
  const { chooser: _, board, rows, question: q, taps, settleAt: __, guesses, ruled, judgedAt: ___, noJudge: ____, log: _____, ...shared } = g;
  return {
    ...shared,
    board: rows.map((row) => ({ row, left: [1, 2, 3].map((l) => board.filter((x) => x.row === row && x.level === l).length) })),
    total: g.asked + board.length,
    question: q && { row: q.row, level: q.level, text: q.text, picture: q.picture, pictureAlt: q.pictureAlt, sound: q.sound, unit: q.closest?.unit ?? null, own: !!q.own, tune: !!q.clip, both: !!q.artist },
    heard: taps.map((t) => t.id),
    buzzers: Object.fromEntries(g.players.map((p) => [p.id, buzzerOf(g, p.id, away.includes(p.id))])),
    answer: q && g.phase !== 'ask' ? { answer: q.answer, also: q.also, note: q.note, credit: q.credit } : null,
    guessed: Object.fromEntries(Object.entries(guesses).map(([id, { n }]) => [id, n])),
    results: q?.closest && g.phase !== 'ask' ? resultsOf(g) : null,
    undo: !!ruled && !g.up && (g.phase === 'ask' || g.phase === 'pick'),
  };
}
