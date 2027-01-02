// Getting into a hosted game, and the connection between its devices. With a Supabase project the
// server checks the code (join_game() and the functions around it in supabase/schema.sql) and the
// devices talk over Realtime. Without one, a game runs between the tabs of one browser.
import { createClient, RealtimeClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Question } from './game';
import type { OpenLink } from './gameRoom';
import { cardQuestion } from './gameSetup';
import { resolveImage } from './images';
import { project, store } from './store';

/** This device's place in a game. `seat` is secret; `player` is the id the others see. */
export interface Seat { code: string; channel: string; seat: string; player: string }
/** Something a game can take questions from: a pack made for games, or one of the library's decks. */
export interface QuestionSource { id: string; kind: 'pack' | 'deck'; title: string; description: string; size: number; load(): Promise<Question[]>;
  /** On a pack kept to this account: puts in the questions, pictures and sounds of a pack file. */
  fill?(file: PackFile, onProgress: (done: number, of: number) => void): Promise<void> }
export interface PackFile { questions: Question[]; media: { id: string; mime: string; data: string }[] }

export interface GameServer {
  start(code: string): Promise<Seat>;
  join(code: string): Promise<Seat>;
  /** The channel a seat is good for now, or null once it is not. */
  channel(seat: Seat): Promise<string | null>;
  /** Takes a player's seat away and returns the game's new channel. */
  remove(player: string): Promise<string>;
  lock(locked: boolean): Promise<void>;
  end(): Promise<void>;
  sources(): Promise<QuestionSource[]>;
  /** Something an <img> can show, or fetch can read, for a question's picture or sound. */
  media(seat: Seat, ref: string): Promise<string>;
  open: OpenLink;
}

/** A code as it is stored: capitals and digits. */
export const cleanCode = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, '');
/** Digits, because a TV remote types those most easily. */
export function suggestCode(): string {
  let n: number;
  do n = crypto.getRandomValues(new Uint32Array(1))[0] & 0xfffff; while (n >= 900_000);
  return String(100_000 + n);
}

const CODE_KEY = 'retrivia.game.code';
/** This phone's code, the same for every game it starts, so that a TV or a player already holding it is never left with an old one. */
export function ownCode(): string {
  let code = '';
  try { code = localStorage.getItem(CODE_KEY) ?? ''; } catch { /* a new one each time will do */ }
  if (!code) keepCode(code = suggestCode());
  return code;
}
export function keepCode(code: string) { try { localStorage.setItem(CODE_KEY, code); } catch { /* same */ } }

const PROBLEMS: Record<string, string> = {
  code: 'No game is open with that code. Check it with the game master.',
  full: 'That game is full.',
  locked: 'The game master has locked this game.',
  taken: 'That code is in use. Choose another.',
  wait: 'Too many wrong codes. Wait ten minutes and try again.',
};

/** `socket` makes a connection for one channel, so that closing it never holds up the next one. */
export function supabaseGames(sb: SupabaseClient, socket: () => RealtimeClient): GameServer {
  async function call<T>(name: string, args: object = {}): Promise<T> {
    const { data, error } = await sb.rpc(name, args);
    if (error) throw new Error(error.message);
    return data as T;
  }
  async function enter(name: 'start_game' | 'join_game', code: string): Promise<Seat> {
    const r = await call<{ problem?: string } & Omit<Seat, 'code'>>(name, { p_code: code });
    if (r.problem) throw new Error(name === 'start_game' && r.problem === 'code' ? 'A code is 4 to 12 letters or digits.' : PROBLEMS[r.problem] ?? 'Something went wrong. Try again.');
    return { code, channel: r.channel, seat: r.seat, player: r.player };
  }
  // One request returns at most 1,000 rows, which is more than any library deck a game needs holds.
  async function deckQuestions(id: string, title: string): Promise<Question[]> {
    const { data, error } = await sb.from('cards').select('id, question, answer, note, alternatives, difficulty, image, source').eq('deck_id', id).limit(1000);
    if (error) throw new Error(error.message);
    return data.map((c) => cardQuestion(c, title, resolveImage(c.image)));
  }
  // The questions go in last, so a pack that stopped halfway still shows as empty.
  async function fillPack(id: string, file: PackFile, onProgress: (done: number, of: number) => void) {
    const check = ({ error }: { error: { message: string } | null }) => { if (error) throw new Error(error.message); };
    if (!Array.isArray(file.questions) || !Array.isArray(file.media)) throw new Error('That is not a pack file.');
    check(await sb.from('game_packs').update({ questions: [] }).eq('id', id));
    check(await sb.from('game_media').delete().eq('pack_id', id));
    for (const [i, m] of file.media.entries()) {
      check(await sb.from('game_media').insert({ id: m.id, pack_id: id, mime: m.mime, data: m.data }));
      onProgress(i + 1, file.media.length);
    }
    check(await sb.from('game_packs').update({ questions: file.questions }).eq('id', id));
  }
  return {
    start: (code) => enter('start_game', code),
    join: (code) => enter('join_game', code),
    channel: (seat) => call('game_channel', { p_seat: seat.seat }),
    remove: (player) => call('remove_from_game', { p_player: player }),
    lock: (locked) => call('lock_game', { p_locked: locked }),
    end: () => call('end_game'),
    async sources() {
      const [packs, decks] = await Promise.all([
        sb.from('game_packs').select('id, title, description, questions, host_id').order('title'),
        sb.from('decks').select('id, title, description, cards(count)').eq('is_library', true).eq('is_public', true).order('title'),
      ]);
      if (packs.error || decks.error) throw new Error((packs.error ?? decks.error)!.message);
      return [
        ...packs.data.map((p): QuestionSource => ({ id: p.id, kind: 'pack', title: p.title, description: p.description, size: p.questions.length, load: async () => p.questions, fill: p.host_id ? (file, onProgress) => fillPack(p.id, file, onProgress) : undefined })),
        ...decks.data.map((d): QuestionSource => ({ id: d.id, kind: 'deck', title: d.title, description: d.description, size: d.cards[0]?.count ?? 0, load: () => deckQuestions(d.id, d.title) })),
      ];
    },
    async media(seat, ref) {
      if (!ref.startsWith('media:')) return ref;
      const data = await call<string | null>('read_game_media', { p_seat: seat.seat, p_id: ref.slice(6) });
      if (!data) throw new Error('The picture or sound could not be loaded.');
      return data;
    },
    open(channel, onMessage, onUp) {
      const line = socket();
      const ch = line.channel(`game:${channel}`, { config: { broadcast: { self: false, ack: false } } });
      let up = false, closed = false;
      ch.on('broadcast', { event: 'm' }, ({ payload }) => { if (!closed) onMessage(payload); })
        .subscribe((status) => { if (closed) return; up = status === 'SUBSCRIBED'; onUp(up); });
      return {
        // A channel that is down would send over HTTP instead, one request for every message.
        send(message) { if (up) void ch.send({ type: 'broadcast', event: 'm', payload: message }); },
        close() { up = false; closed = true; void line.disconnect(); },
      };
    },
  };
}

/** Codes are not checked here: every tab in this browser is the same person. */
export function localGames(): GameServer {
  const seat = (code: string): Seat => ({ code, channel: code, seat: crypto.randomUUID(), player: crypto.randomUUID() });
  return {
    async start(code) { localStorage.setItem('retrivia.trial.channel', code); return seat(code); },
    async join(code) { return seat(code); },
    async channel(s) { return s.channel; },
    // Test copy only: removing works without a server, on the same channel.
    async remove() { return localStorage.getItem('retrivia.trial.channel') ?? ''; },
    async lock() {},
    async end() {},
    async sources() {
      const { SAMPLE_QUESTIONS } = await import('./samplePack');
      // Test copy only: on phones, the sample pack. On the wall, as many packs as a full New Year's setup has.
      if (!window.location.search.startsWith('?packs')) return [{ id: 'sample', kind: 'pack', title: 'Sample pack', description: 'A few easy questions to try a game with.', size: SAMPLE_QUESTIONS.length, load: async () => SAMPLE_QUESTIONS }];
      const stub = (id: string, kind: 'pack' | 'deck', title: string, size: number): QuestionSource => ({ id, kind, title, description: 'Made up, to look at the setup screen.', size, load: async () => SAMPLE_QUESTIONS });
      return [stub('christmas', 'pack', 'Christmas', 115), stub('closest', 'pack', 'Closest guess', 70), stub('rebus', 'pack', 'Rebus puzzles', 82),
        ...['Punch Drunks', 'Disorder in the Court', 'In the Sweet Pie and Pie', 'An Ache in Every Stake', 'A Plumbing We Will Go', 'Violent Is the Word for Curly', 'Healthy, Wealthy and Dumb', 'Calling All Curs', 'Half-Wits Holiday', 'Men in Black'].map((t, i) => stub(`s${i}`, 'pack', `Stooges: ${t}`, 12)),
        ...(['Emoji mix', 'Emoji movies', 'Word scramble'] as const).map((title, k): QuestionSource => ({ id: `emoji${k}`, kind: 'deck', title, description: '', size: 85, load: async () => Array.from({ length: 85 }, (_, i) => ({ ...SAMPLE_QUESTIONS[0], closest: undefined, picture: null, sound: null, id: `e${k}-${i}`, row: title, level: (i % 3) + 1, text: `Name this made-up thing ${k}-${i}: 🌊🐴`, answer: `Thing ${k}-${i}`, also: [], note: i % 2 ? 'A made-up note about this puzzle that takes a little while to read, so that a long answer can be seen on every screen.' : '' })) })),
        ...Array.from({ length: 62 }, (_, i) => stub(`d${i}`, 'deck', `Subject ${i + 1}`, 60))];
    },
    async media(_, ref) { return ref; },
    open(channel, onMessage, onUp) {
      const bc = new BroadcastChannel(`game:${channel}`);
      bc.onmessage = (e) => onMessage(e.data);
      const t = setTimeout(() => onUp(true), 0);
      return { send: (m) => bc.postMessage(m), close() { clearTimeout(t); bc.close(); } };
    },
  };
}

const socketTo = (p: { url: string; key: string }) => () => new RealtimeClient(`${p.url.replace(/^http/, 'ws')}/realtime/v1`, { params: { apikey: p.key }, heartbeatIntervalMs: 10_000 });

/** Test copy only: phones talk over the live connection, with no server to check codes and nothing written to it. */
function phoneGames(open: GameServer['open']): GameServer {
  const seat = (code: string): Seat => ({ code, channel: `trial-${code}`, seat: crypto.randomUUID(), player: crypto.randomUUID() });
  return { ...localGames(), open, async start(code) { localStorage.setItem('retrivia.trial.channel', `trial-${code}`); return seat(code); }, async join(code) { return seat(code); } };
}

export const games: GameServer = project
  ? phoneGames(supabaseGames(createClient(project.url, project.key, { accessToken: () => store.accessToken() }), socketTo(project)).open)
  : localGames();
