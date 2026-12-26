// The rules of a hosted buzzer game, as pure functions. One device (the host's) holds a Game and
// applies these; every other device only ever receives viewOf(game), which leaves the answer out
// until it is shown.

export interface Question {
  id: string;
  /** The board row this question sits in. */
  row: string;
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
  credit: string;
}

export interface Player { id: string; name: string; score: number }
/** `at` is when the buzzer was pressed, on the host's clock. */
export interface Tap { id: string; at: number }
/** How a player's go at a question ended. `late` ran out of time. */
export type Mark = 'right' | 'wrong' | 'late';
/** What a player's buzzer is doing. `beaten` pressed after someone else, `idle` has nothing to press for. */
export type BuzzerState = 'ready' | 'buzzed' | 'first' | 'beaten' | Mark | 'away' | 'idle';
/** public/tv.js has the same words. */
export const BUZZER_WORDS: Record<BuzzerState, string> = { ready: 'Ready', buzzed: 'Buzzed', first: 'Buzzed first', beaten: 'Too late', right: 'Right', wrong: 'Missed', late: 'Out of time', away: 'Not connected', idle: '' };
export type Phase = 'lobby' | 'pick' | 'ask' | 'judge' | 'over';

/** What is the same on the host's device and in what everyone is sent. */
interface Shared {
  title: string;
  /** In `ask` the question is up, in `judge` its answer is shown and being marked, in `pick` someone is choosing. */
  phase: Phase;
  players: Player[];
  /** Whose turn it is to choose from the board. */
  picker: string | null;
  /** How long a player has to answer after buzzing first. 0 for no limit. */
  answerMs: number;
  /** Whether a wrong answer, or running out of time, costs what the question is worth. */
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
  /** When they run out of time. Null with nobody up, or no limit. */
  dueAt: number | null;
  /** Everyone who has had a go at this question. They cannot buzz for it again. */
  marks: Record<string, Mark>;
  /** Everyone who pressed for this turn too, but not first. */
  beaten: string[];
  /** How many times the sound has been asked for. */
  plays: number;
}

export interface Game extends Shared {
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
}

/** What the other devices are sent. */
export interface View extends Shared {
  /** How many questions of each level are left in each row. */
  board: { row: string; left: number[] }[];
  total: number;
  question: Pick<Question, 'row' | 'level' | 'text' | 'picture' | 'pictureAlt' | 'sound'> | null;
  /** Everyone whose press has arrived, so a phone knows to stop sending it. */
  heard: string[];
  buzzers: Record<string, BuzzerState>;
  answer: Pick<Question, 'answer' | 'also' | 'note' | 'credit'> | null;
}

/** What the game is called on screen. */
export const GAME_NAME = 'Fast Hands';
export const MAX_PLAYERS = 16;
export const MAX_ROWS = 6;
/** How long taps are collected after the first one arrives, so a slower connection is not beaten by a faster one. */
export const SETTLE_MS = 500;
/** The most a tap can be dated back from when it arrived. */
export const MAX_CREDIT_MS = 2000;
/** The wait between a question being chosen and it opening, so every screen has it (and its picture or sound) in time. */
export const LEAD_MS = 1000;
export const MEDIA_LEAD_MS = 3000;
/** The wait before the buzzers open again after a miss, so they open on every phone at once. */
export const REOPEN_MS = 600;

export const pointsFor = (level: number) => level * 100;

/** A name fit to show: single spaces, at most 16 characters, or '' when nothing is left. */
export const cleanName = (name: string) => name.replace(/\s+/g, ' ').trim().slice(0, 16).trim();

/** Another round goes on from the last one's `turn`, so that a phone never takes a new question for one it pressed for. */
export function newGame(title: string, questions: Question[], rules: Pick<Game, 'losePoints' | 'answerMs'>, players: Player[] = [], turn = 0): Game {
  return {
    title, ...rules, phase: 'lobby', players: players.map((p) => ({ ...p, score: 0 })), picker: null, chooser: null,
    board: questions, rows: [...new Set(questions.map((q) => q.row))], asked: 0, question: null,
    turn, showAt: 0, openAt: 0, up: null, dueAt: null, marks: {}, beaten: [], plays: 0, taps: [], settleAt: null,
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
  return { ...g, players: [...g.players, { id, name, score: 0 }] };
}

function playerAfter(g: Game, id: string | null): string | null {
  const i = g.players.findIndex((p) => p.id === id);
  return g.players.length ? g.players[(i + 1) % g.players.length].id : null;
}

export function remove(g: Game, id: string, now: number): Game {
  const next = playerAfter(g, id);
  const base = g.up === id ? endGo(g, 'late', now) : g;
  const { [id]: _, ...marks } = base.marks;
  const taps = base.taps.filter((t) => t.id !== id);
  return {
    ...base, marks, taps, beaten: base.beaten.filter((p) => p !== id), settleAt: taps.length ? base.settleAt : null, players: g.players.filter((p) => p.id !== id),
    picker: base.picker !== id ? base.picker : next === id ? null : next,
  };
}

export function start(g: Game, random: () => number = Math.random): Game {
  if (g.phase !== 'lobby' || !g.players.length) return g;
  return { ...g, phase: 'pick', picker: g.players[Math.floor(random() * g.players.length)].id };
}

/** Puts the next question of that row and level up. Refused when the cell is empty. */
export function pick(g: Game, row: string, level: number, now: number): Game {
  const question = g.phase === 'pick' ? g.board.find((q) => q.row === row && q.level === level) : undefined;
  if (!question) return g;
  const showAt = now + (question.picture || question.sound ? MEDIA_LEAD_MS : LEAD_MS);
  return {
    ...g, phase: 'ask', question, board: g.board.filter((q) => q !== question), asked: g.asked + 1, chooser: g.picker,
    turn: g.turn + 1, showAt, openAt: showAt, up: null, dueAt: null, marks: {}, beaten: [], plays: 0, taps: [], settleAt: null,
  };
}

/** Records a press. `at` is the phone's own estimate on the host's clock, kept within what is possible. */
export function tap(g: Game, id: string, turn: number, at: number, now: number): Game {
  if (g.phase !== 'ask' || g.up === id || turn !== g.turn || now < g.openAt || !Number.isFinite(at)) return g;
  if (g.marks[id] || !g.players.some((p) => p.id === id) || g.taps.some((t) => t.id === id) || g.beaten.includes(id)) return g;
  if (g.up) return { ...g, beaten: [...g.beaten, id] };
  const when = Math.min(now, Math.max(at, g.openAt, now - MAX_CREDIT_MS));
  return { ...g, taps: [...g.taps, { id, at: when }], settleAt: g.settleAt ?? now + SETTLE_MS };
}

/** Lets time pass: announces who buzzed first, and ends the go of a player who has run out of time. */
export function tick(g: Game, now: number): Game {
  if (g.phase !== 'ask') return g;
  if (g.dueAt !== null && now >= g.dueAt) return endGo(g, 'late', now);
  if (g.settleAt === null || now < g.settleAt) return g;
  const first = g.taps.reduce((a, b) => (b.at < a.at ? b : a));
  return { ...g, up: first.id, dueAt: g.answerMs ? now + g.answerMs : null, beaten: g.taps.filter((t) => t !== first).map((t) => t.id), taps: [], settleAt: null };
}
/** When tick has something to do next. */
export const deadline = (g: Game) => (g.phase === 'ask' ? g.dueAt ?? g.settleAt : null);

/** Ends the go of whoever is up before the answer is shown, and opens the buzzers again for everyone still in. */
export function endGo(g: Game, mark: 'wrong' | 'late', now: number): Game {
  if (!g.up) return g;
  const next = setMark(g, g.up, mark);
  return g.phase === 'ask' ? { ...next, up: null, dueAt: null, beaten: [], turn: g.turn + 1, openAt: now + REOPEN_MS } : { ...next, phase: 'pick', up: null };
}

/** Puts a player who ran out of time back up, for an answer the host heard in time. They are not timed again. */
export function backIn(g: Game, id: string): Game {
  if (g.phase !== 'ask' || g.up || g.marks[id] !== 'late') return g;
  const { [id]: _, ...marks } = g.marks;
  return { ...g, marks, players: g.players.map((p) => (p.id === id ? { ...p, score: p.score - worth(g, 'late') } : p)), up: id, beaten: [], taps: [], settleAt: null };
}

/** Shows the answer. With nobody up there is nothing to mark, so the board comes back. */
export function reveal(g: Game): Game {
  if (g.phase !== 'ask') return g;
  const done: Game = { ...g, taps: [], settleAt: null, dueAt: null, picker: playerAfter(g, g.chooser) };
  return { ...done, phase: g.up ? 'judge' : 'pick' };
}

/** Marks the player who is up, now that the answer is shown. */
export function judge(g: Game, mark: 'right' | 'wrong'): Game {
  if (g.phase !== 'judge' || !g.up) return g;
  return { ...setMark(g, g.up, mark), phase: 'pick', up: null };
}

const worth = (g: Game, mark: Mark | undefined) => (mark === 'right' ? 1 : mark && g.losePoints ? -1 : 0) * pointsFor(g.question?.level ?? 0);

/**
 * Sets or changes how a player's go ended, and their score with it. Works until the next question is
 * chosen, so a wrong tap can be put right, or an answer that came at the last moment accepted. Whoever
 * was right chooses next; with nobody right it is the player after the one who chose.
 */
export function setMark(g: Game, id: string, mark: Mark): Game {
  if (!g.players.some((p) => p.id === id) || !g.question) return g;
  const marks = { ...g.marks, [id]: mark };
  const by = worth(g, mark) - worth(g, g.marks[id]);
  const right = Object.keys(marks).find((k) => marks[k] === 'right');
  return { ...g, marks, players: g.players.map((p) => (p.id === id ? { ...p, score: p.score + by } : p)), picker: right ?? playerAfter(g, g.chooser) };
}

export const playSound = (g: Game): Game => (g.question?.sound ? { ...g, plays: g.plays + 1 } : g);

export const finish = (g: Game): Game => ({ ...g, phase: 'over', up: null });
/** The final scores were shown too soon. */
export const playOn = (g: Game): Game => ({ ...g, phase: 'pick' });

function buzzerOf(g: Game, id: string, away: boolean): BuzzerState {
  if (g.phase === 'over') return 'idle';
  if (g.up === id) return 'first';
  if (g.marks[id]) return g.marks[id];
  if (g.beaten.includes(id)) return 'beaten';
  if (g.taps.some((t) => t.id === id)) return 'buzzed';
  if (away) return 'away';
  return g.phase === 'ask' || g.phase === 'lobby' ? 'ready' : 'idle';
}

/** What everyone else may see now. The answer is in it only once it has been shown. `away` are the players not connected. */
export function viewOf(g: Game, away: string[] = []): View {
  const { chooser: _, board, rows, question: q, taps, settleAt: __, ...shared } = g;
  return {
    ...shared,
    board: rows.map((row) => ({ row, left: [1, 2, 3].map((l) => board.filter((x) => x.row === row && x.level === l).length) })),
    total: g.asked + board.length,
    question: q && { row: q.row, level: q.level, text: q.text, picture: q.picture, pictureAlt: q.pictureAlt, sound: q.sound },
    heard: taps.map((t) => t.id),
    buzzers: Object.fromEntries(g.players.map((p) => [p.id, buzzerOf(g, p.id, away.includes(p.id))])),
    answer: q && g.phase !== 'ask' ? { answer: q.answer, also: q.also, note: q.note, credit: q.credit } : null,
  };
}
