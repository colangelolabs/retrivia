// Keeps the devices in one game in step. hostRoom runs on the host's device, which holds the game;
// guestRoom runs on every other phone. public/tv.js speaks the same messages without this file.
//
// Every message is sent to everyone and may be lost, so each side repeats itself: the host sends the
// whole view on every change and every few seconds, and a phone repeats a tap until the view shows it.
import { deadline, join, pick, remove, tap, tick, viewOf, type Game, type View } from './game';

/** A connection to everyone in the game. Nothing is delivered while it is down. `onUp` is never called before open returns. */
export interface Link { send(message: GuestMessage | HostMessage): void; close(): void }
export type OpenLink = (channel: string, onMessage: (message: unknown) => void, onUp: (up: boolean) => void) => Link;

export type GuestMessage =
  | { t: 'hi'; id: string; name: string }
  | { t: 'ping'; id: string; c: number; tv?: boolean }
  | { t: 'tap'; id: string; turn: number; at: number }
  | { t: 'pick'; id: string; row: string; level: number };
export type HostMessage =
  /** `n` only grows, so a view that arrives out of order is dropped. */
  | { t: 'view'; n: number; view: View }
  | { t: 'pong'; id: string; c: number; h: number }
  /** The game moved to a new channel, or ended: ask the server for a seat again. */
  | { t: 'moved' };

export const BEAT_MS = 4000;
const RESEND_MS = 350;
const PING_MS = 25_000;
/** Without a view for this long, the connection or the host is gone. */
export const STALE_MS = 11_000;
/** Without a word from a device for this long, it is shown as away. */
export const AWAY_MS = 60_000;

type Raw = Record<string, unknown>;
const str = (v: unknown, max = 80): v is string => typeof v === 'string' && v.length > 0 && v.length <= max;
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** A message from a guest, or null when it is not one. Anyone with the code can send anything. */
export function readGuestMessage(m: unknown): GuestMessage | null {
  const r = (m ?? {}) as Raw;
  if (!str(r.id)) return null;
  if (r.t === 'hi') return str(r.name) ? { t: 'hi', id: r.id, name: r.name } : null;
  if (r.t === 'ping') return num(r.c) ? { t: 'ping', id: r.id, c: r.c, tv: r.tv === true } : null;
  if (r.t === 'tap') return num(r.turn) && num(r.at) ? { t: 'tap', id: r.id, turn: r.turn, at: r.at } : null;
  if (r.t === 'pick') return str(r.row) && num(r.level) ? { t: 'pick', id: r.id, row: r.row, level: r.level } : null;
  return null;
}

export interface HostState { game: Game; view: View; up: boolean; tvs: number; away: string[] }
export interface HostRoom {
  /** Applies a rule from game.ts, then saves and sends the result. */
  act(change: (g: Game, now: number) => Game): void;
  /** Carries on in a new channel without one player. Everyone else is told to ask for their seat again. */
  moveWithout(id: string, channel: string): void;
  close(): void;
}

/** `now` and `onChange` are the device's clock and what to redraw with. */
export function hostRoom(open: OpenLink, channel: string, first: Game, onChange: (s: HostState) => void, now: () => number = Date.now): HostRoom {
  let game = first;
  let up = false;
  let upSince = now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let repeat: typeof timer;
  const seen = new Map<string, number>();
  const tvs = new Map<string, number>();
  let link = connect(channel);

  function connect(to: string): Link {
    upSince = now();
    // Nothing said in a channel the game has left counts, such as a removed player asking to come back.
    return open(to, (m) => { if (to === channel) receive(m); }, (isUp) => { if (to !== channel) return; if (isUp !== up) upSince = now(); up = isUp; publish(); });
  }
  function publish() {
    const t = now();
    const view = viewOf(game);
    if (up) link.send({ t: 'view', n: t, view });
    const recent = (m: Map<string, number>, id: string) => t - (m.get(id) ?? 0) < AWAY_MS;
    onChange({ game, view, up, tvs: [...tvs.keys()].filter((id) => recent(tvs, id)).length, away: game.players.filter((p) => seen.has(p.id) && !recent(seen, p.id)).map((p) => p.id) });
  }
  /** Wakes when the game next changes by itself. */
  function arm() {
    clearTimeout(timer);
    const at = deadline(game);
    if (at !== null) timer = setTimeout(() => act((g) => g), Math.max(0, at - now()));
  }
  function act(change: (g: Game, now: number) => Game) {
    const t = now();
    const next = tick(change(game, t), t);
    if (next !== game) {
      game = next;
      publish();
      // Once more, so one lost message is not noticed.
      clearTimeout(repeat);
      repeat = setTimeout(publish, 300);
    }
    arm();
  }
  function receive(raw: unknown) {
    const m = readGuestMessage(raw);
    if (!m) return;
    if (m.t === 'ping') {
      link.send({ t: 'pong', id: m.id, c: m.c, h: now() });
      (m.tv ? tvs : seen).set(m.id, now());
      return;
    }
    seen.set(m.id, now());
    if (m.t === 'hi') act((g) => join(g, m.id, m.name));
    if (m.t === 'tap') act((g, t) => tap(g, m.id, m.turn, m.at, t));
    if (m.t === 'pick' && game.picker === m.id) act((g, t) => pick(g, m.row, m.level, t));
  }

  const beat = setInterval(() => {
    if (!up && now() - upSince > STALE_MS) { link.close(); link = connect(channel); }
    publish();
  }, BEAT_MS);
  publish();
  arm();
  return {
    act,
    moveWithout(id, to) {
      link.send({ t: 'moved' });
      const old = link;
      // Leave the old channel once the message is on its way.
      setTimeout(() => old.close(), 1000);
      up = false;
      channel = to;
      link = connect(to);
      act((g, t) => remove(g, id, t));
    },
    close() { clearInterval(beat); clearTimeout(timer); clearTimeout(repeat); link.close(); },
  };
}

export interface GuestState {
  view: View | null;
  /** False when nothing has been heard from the host for a while. */
  live: boolean;
  /** The turn this phone has pressed for, or 0. */
  tapped: number;
  /** Add to this device's clock to get the host's. */
  offset: number;
}
export interface GuestRoom {
  tap(at: number): void;
  pick(row: string, level: number): void;
  /** Checks the connection at once, for a phone that has just been woken. */
  wake(): void;
  close(): void;
}

/** `reseat` asks the server which channel this device's seat is good for: null means it has none any more. */
export function guestRoom(open: OpenLink, channel: string, me: { id: string; name: string }, reseat: () => Promise<string | null>, onChange: (s: GuestState | null) => void, now: () => number = Date.now): GuestRoom {
  let state: GuestState = { view: null, live: false, tapped: 0, offset: 0 };
  let up = false;
  let heardAt = now();
  let newest = 0;
  let mine: { turn: number; at: number } | null = null;
  let wantedPick: { row: string; level: number; asked: number } | null = null;
  let samples: { rtt: number; offset: number }[] = [];
  let checking = false;
  let closed = false;
  let link = connect(channel);

  function set(change: Partial<GuestState>) { state = { ...state, ...change }; if (!closed) onChange(state); }
  function connect(to: string): Link {
    up = false;
    return open(to, receive, (isUp) => { up = isUp; if (isUp) { hello(); sync(); } });
  }
  function hello() { if (up) link.send({ t: 'hi', id: me.id, name: me.name }); }
  function ping() { if (up) link.send({ t: 'ping', id: me.id, c: now() }); }
  /** Several quick pings: the one with the shortest round trip gives the best clock reading. */
  function sync() { samples = []; for (let i = 0; i < 6; i++) setTimeout(ping, i * 250); }

  function receive(raw: unknown) {
    const m = (raw ?? {}) as Raw;
    if (m.t === 'pong' && m.id === me.id && num(m.c) && num(m.h)) {
      const rtt = now() - m.c;
      if (rtt < 0) return;
      samples = [...samples, { rtt, offset: m.h - m.c - rtt / 2 }].slice(-8);
      const best = samples.reduce((a, b) => (b.rtt < a.rtt ? b : a));
      if (best.offset !== state.offset) set({ offset: best.offset });
    } else if (m.t === 'view' && num(m.n) && m.n > newest) {
      newest = m.n;
      heardAt = now();
      const view = m.view as View;
      if (mine && (mine.turn !== view.turn || view.up || view.heard.includes(me.id))) mine = null;
      if (wantedPick && (view.phase !== 'pick' || view.asked !== wantedPick.asked)) wantedPick = null;
      if (view.phase !== 'over' && !view.players.some((p) => p.id === me.id)) hello();
      set({ view, live: true });
    } else if (m.t === 'moved') void check();
  }
  /** Finds out where the game is now, and reconnects there. */
  async function check() {
    if (checking) return;
    checking = true;
    try {
      const to = await reseat();
      if (closed) return;
      if (to === null) { close(); onChange(null); return; }
      link.close();
      channel = to;
      heardAt = now();
      link = connect(to);
    } catch { /* offline: the next beat tries again */ } finally { checking = false; }
  }
  function close() { closed = true; clearInterval(resend); clearInterval(pings); clearInterval(watch); link.close(); }

  const resend = setInterval(() => {
    if (!up) return;
    if (mine) link.send({ t: 'tap', id: me.id, ...mine });
    if (wantedPick) link.send({ t: 'pick', id: me.id, row: wantedPick.row, level: wantedPick.level });
  }, RESEND_MS);
  const pings = setInterval(ping, PING_MS);
  const watch = setInterval(() => {
    const quiet = now() - heardAt;
    if (quiet > STALE_MS) { if (state.live) set({ live: false }); heardAt = now(); void check(); }
  }, 1000);

  return {
    tap(at) {
      const { view } = state;
      if (!view || view.phase !== 'ask' || state.tapped === view.turn) return;
      mine = { turn: view.turn, at: at + state.offset };
      set({ tapped: view.turn });
      if (up) link.send({ t: 'tap', id: me.id, ...mine });
    },
    pick(row, level) {
      const { view } = state;
      if (!view || view.phase !== 'pick') return;
      wantedPick = { row, level, asked: view.asked };
      if (up) link.send({ t: 'pick', id: me.id, row, level });
    },
    wake() {
      if (closed) return;
      if (now() - heardAt > BEAT_MS * 2) void check(); else sync();
    },
    close,
  };
}
