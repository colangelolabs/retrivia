// Keeps the devices in one game in step. hostRoom runs on the host's device, which holds the game;
// guestRoom runs on every other phone. public/tv.js speaks the same messages without this file.
//
// Every message is sent to everyone and may be lost, so each side repeats itself: the host sends the
// whole view on every change and every few seconds, and a phone repeats a tap until the view shows it.
import { deadline, guess, join, newGame, openNow, pick, remove, reveal, rule, split, tap, tick, undo, viewOf, type Game, type Mark, type Part, type View } from './game';
import { makeKeys, seal, unseal, type Keys, type Sealed } from './seal';

/** A connection to everyone in the game. Nothing is delivered while it is down. `onUp` is never called before open returns. */
export interface Link { send(message: GuestMessage | HostMessage): void; close(): void }
export type OpenLink = (channel: string, onMessage: (message: unknown) => void, onUp: (up: boolean) => void) => Link;

export type GuestMessage =
  | { t: 'hi'; id: string; name: string; key?: string }
  | { t: 'ping'; id: string; c: number; tv?: boolean; key?: string }
  /** From the judge's phone: a ruling on whoever is `up`, showing everyone the answer, or taking a ruling back. */
  | { t: 'rule'; id: string; turn: number; up: string; mark: Mark; part?: Part }
  | { t: 'reveal'; id: string; turn: number }
  | { t: 'undo'; id: string; turn: number }
  /** From the judge's phone: the question they made up has been asked. */
  | { t: 'open'; id: string; turn: number }
  | { t: 'tap'; id: string; turn: number; at: number }
  | { t: 'pick'; id: string; row: string; level: number }
  | { t: 'guess'; id: string; turn: number; value: number; n: number }
  /** The phone's screen went off, or it went to another app. */
  | { t: 'away'; id: string };
export type HostMessage =
  /** `n` only grows, so a view that arrives out of order is dropped. */
  | { t: 'view'; n: number; view: View }
  /** The answer, for the judge's phone alone. */
  | { t: 'brief'; id: string; sealed: Sealed }
  | { t: 'pong'; id: string; c: number; h: number }
  /** The game moved to a new channel, or ended: ask the server for a seat again. */
  | { t: 'moved' }
  /** The host has ended the game. A device that misses this finds out by asking the server. */
  | { t: 'ended' };

export const BEAT_MS = 4000;
const RESEND_MS = 350;
const PING_MS = 10_000;
/** Without a view for this long, a phone says that it is reconnecting. The host sends one every BEAT_MS. */
export const QUIET_MS = 6000;
/** Without a view for this long, the connection or the host is gone. */
export const STALE_MS = 11_000;
/** Without a word from a device for this long, it is shown as not connected. */
export const AWAY_MS = 25_000;
/** A clock reading that took longer than this both ways is too rough to use. */
const SLOW_MS = 1500;

type Raw = Record<string, unknown>;
const str = (v: unknown, max = 80): v is string => typeof v === 'string' && v.length > 0 && v.length <= max;
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** A message from a guest, or null when it is not one. Anyone with the code can send anything. */
export function readGuestMessage(m: unknown): GuestMessage | null {
  const r = (m ?? {}) as Raw;
  if (!str(r.id)) return null;
  const key = str(r.key, 120) ? r.key : undefined;
  if (r.t === 'hi') return str(r.name) ? { t: 'hi', id: r.id, name: r.name, key } : null;
  if (r.t === 'ping') return num(r.c) ? { t: 'ping', id: r.id, c: r.c, tv: r.tv === true, key } : null;
  if (r.t === 'rule') {
    if (!num(r.turn) || !str(r.up) || (r.mark !== 'right' && r.mark !== 'half' && r.mark !== 'wrong')) return null;
    return { t: 'rule', id: r.id, turn: r.turn, up: r.up, mark: r.mark, part: r.part === 'song' || r.part === 'artist' ? r.part : undefined };
  }
  if (r.t === 'reveal' || r.t === 'undo' || r.t === 'open') return num(r.turn) ? { t: r.t, id: r.id, turn: r.turn } : null;
  if (r.t === 'tap') return num(r.turn) && num(r.at) ? { t: 'tap', id: r.id, turn: r.turn, at: r.at } : null;
  if (r.t === 'guess') return num(r.turn) && num(r.value) && num(r.n) ? { t: 'guess', id: r.id, turn: r.turn, value: r.value, n: r.n } : null;
  if (r.t === 'away') return { t: 'away', id: r.id };
  if (r.t === 'pick') return str(r.row) && num(r.level) ? { t: 'pick', id: r.id, row: r.row, level: r.level } : null;
  return null;
}

export interface HostState { game: Game; view: View; up: boolean; tvs: number }
export interface HostRoom {
  /** Applies a rule from game.ts, then saves and sends the result. */
  act(change: (g: Game, now: number) => Game): void;
  /** Carries on in a new channel without one player. Everyone else is told to ask for their seat again. */
  moveWithout(id: string, channel: string): void;
  /** Connects afresh, for a phone that has been in another app: its old connection may be dead without knowing. */
  wake(): void;
  /** Tells everyone that the game has ended, a few times, and closes. */
  end(): void;
  close(): void;
}

/** `own` is the player on the host's own device. `now` and `onChange` are the device's clock and what to redraw with. */
export function hostRoom(open: OpenLink, channel: string, first: Game, own: string | null, onChange: (s: HostState) => void, now: () => number = Date.now): HostRoom {
  // A game saved by an older version of the page may lack what was added since.
  let game: Game = { ...newGame('', [], first), ...first };
  let up = false;
  let upSince = now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let repeat: typeof timer;
  const seen = new Map(first.players.map((p) => [p.id, now()]));
  const tvs = new Map<string, number>();
  /** Each phone's public key, to send the judge the answer with. */
  const keys = new Map<string, string>();
  let ended = false;
  let link = connect(channel);

  function connect(to: string): Link {
    upSince = now();
    // Nothing said in a channel the game has left counts, such as a removed player asking to come back.
    return open(to, (m) => { if (to === channel) receive(m); }, (isUp) => { if (to !== channel) return; if (isUp !== up) upSince = now(); up = isUp; publish(); });
  }
  const recent = (m: Map<string, number>, id: string) => now() - (m.get(id) ?? 0) < AWAY_MS;
  /** The host's own player is never heard from here. */
  const isAway = (id: string) => id !== own && !recent(seen, id);
  const away = () => game.players.map((p) => p.id).filter(isAway);
  /** Every message reaches everyone, so the answer is locked to the judge's phone. */
  function brief() {
    const { judge, question: q, asked, phase } = game;
    const key = judge ? keys.get(judge) : undefined;
    if (!judge || judge === own || !q || !key || phase !== 'ask') return;
    const to = link;
    seal(key, { asked, answer: q.answer, also: q.also, artist: q.artist }).then((sealed) => { if (!ended && to === link) to.send({ t: 'brief', id: judge, sealed }); }).catch(() => { /* the host can rule instead */ });
  }
  function publish() {
    if (ended) return;
    const view = viewOf(game, away());
    if (up) { link.send({ t: 'view', n: now(), view }); brief(); }
    onChange({ game, view, up, tvs: [...tvs.keys()].filter((id) => recent(tvs, id)).length });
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
    if (m.t === 'away') { seen.set(m.id, 0); publish(); return; }
    const back = isAway(m.id);
    const newKey = (m.t === 'ping' || m.t === 'hi') && !!m.key && keys.get(m.id) !== m.key;
    if ((m.t === 'ping' || m.t === 'hi') && m.key) keys.set(m.id, m.key);
    if (m.t === 'ping') {
      link.send({ t: 'pong', id: m.id, c: m.c, h: now() });
      (m.tv ? tvs : seen).set(m.id, now());
      if (back || (newKey && m.id === game.judge)) publish();
      return;
    }
    seen.set(m.id, now());
    if (back || (newKey && m.id === game.judge)) publish();
    if (m.t === 'hi') act((g) => join(g, m.id, m.name));
    if (m.t === 'tap') act((g, t) => tap(g, m.id, m.turn, m.at, t));
    if (m.t === 'guess') act((g, t) => guess(g, m.id, m.turn, m.value, m.n, t));
    if (m.t === 'pick') act((g, t) => pick(g, m.id, m.row, m.level, t, away(), own));
    if (m.t === 'rule' || m.t === 'reveal' || m.t === 'undo' || m.t === 'open') {
      act((g, t) => {
        // Only the judge, and only about what is on the screens now, so that a repeat changes nothing.
        if (m.id !== g.judge || m.turn !== g.turn) return g;
        // A buzz that got in first stands, even one still being settled.
        if (m.t === 'reveal') return g.up || g.taps.length ? g : reveal(g, t);
        if (m.t === 'undo') return undo(g);
        if (m.t === 'open') return openNow(g, t);
        if (g.up !== m.up) return g;
        // After an undo the answer has been shown, so one half is just scored, with nothing left to steal.
        return m.part && g.phase === 'ask' ? split(g, m.part, t, away()) : rule(g, m.mark, t, away());
      });
    }
  }

  function wake() {
    link.close(); up = false; link = connect(channel);
    // This device heard nobody while it slept, which says nothing about them.
    seen.forEach((at, id) => { if (at) seen.set(id, now()); });
    publish();
  }

  const beat = setInterval(() => {
    if (!up && now() - upSince > STALE_MS) wake(); else publish();
  }, BEAT_MS);
  function stop() { clearInterval(beat); clearTimeout(timer); clearTimeout(repeat); }
  publish();
  arm();
  return {
    act,
    wake,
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
    end() {
      ended = true;
      stop();
      const say = () => link.send({ t: 'ended' });
      say();
      setTimeout(say, 300);
      setTimeout(() => { say(); link.close(); }, 1000);
    },
    close() { stop(); if (!ended) link.close(); },
  };
}

/** What the judge's phone is told: the answer to question number `asked`. */
export interface Brief { asked: number; answer: string; also: string[]; artist?: string }
export interface GuestState {
  /** Set while this phone is the judge. */
  brief: Brief | null;
  view: View | null;
  /** False when nothing has been heard from the host for a while. */
  live: boolean;
  /** The host has ended the game, and nothing more will come. */
  ended: boolean;
  /** The turn this phone has pressed for, or 0. */
  tapped: number;
  /** How many presses from this phone never reached the host, so that each can be owned up to. */
  lost: number;
  /** The last closest guess sent from here, and the turn it was for. It has arrived once the view's `guessed` holds its `n`. */
  guess: { turn: number; value: number; n: number } | null;
  /** Add to this device's clock to get the host's. */
  offset: number;
}
export interface GuestRoom {
  tap(at: number): void;
  guess(value: number): void;
  pick(row: string, level: number): void;
  /** For the judge: a ruling on whoever is up, showing everyone the answer, taking a ruling back, and opening the buzzers. */
  rule(mark: Mark, part?: Part): void;
  reveal(): void;
  undo(): void;
  open(): void;
  /** Checks the connection at once, for a phone that has just been woken. */
  wake(): void;
  /** Tells the host that this phone is off the game for now. */
  sleep(): void;
  close(): void;
}

/** `reseat` asks the server which channel this device's seat is good for: null means it has none any more. */
export function guestRoom(open: OpenLink, channel: string, me: { id: string; name: string }, reseat: () => Promise<string | null>, onChange: (s: GuestState | null) => void, now: () => number = Date.now): GuestRoom {
  let state: GuestState = { brief: null, view: null, live: false, ended: false, tapped: 0, lost: 0, guess: null, offset: 0 };
  let up = false;
  let heardAt = now();
  let newest = 0;
  let mine: { turn: number; at: number; practice?: boolean } | null = null;
  let wantedPick: { row: string; level: number; asked: number } | null = null;
  let samples: { rtt: number; offset: number }[] = [];
  /** The host's clock is at least this far ahead: a view cannot arrive before it was sent. */
  let atLeast = -Infinity;
  let checking = false;
  let closed = false;
  /** The judge's last word, repeated until the screens change. */
  let said: { message: GuestMessage; turn: number; up: string | null; phase: string; openAt: number } | null = null;
  let keys: Keys | null = null;
  let link = connect(channel);

  function set(change: Partial<GuestState>) { state = { ...state, ...change }; if (!closed) onChange(state); }
  function connect(to: string): Link {
    up = false;
    return open(to, receive, (isUp) => { up = isUp; if (isUp) { hello(); sync(); } });
  }
  function hello() { if (up) link.send({ t: 'hi', id: me.id, name: me.name, key: keys?.pub }); }
  function ping() { if (up) link.send({ t: 'ping', id: me.id, c: now(), key: keys?.pub }); }
  // A browser that cannot do this is never shown an answer, and the host rules when it is its turn.
  makeKeys().then((made) => { keys = made; if (!closed) ping(); }).catch(() => {});
  /** Several quick pings: the one with the shortest round trip gives the best clock reading. */
  function sync() { samples = []; atLeast = -Infinity; for (let i = 0; i < 6; i++) setTimeout(ping, i * 250); }

  function receive(raw: unknown) {
    const m = (raw ?? {}) as Raw;
    if (m.t === 'pong' && m.id === me.id && num(m.c) && num(m.h)) {
      const rtt = now() - m.c;
      if (rtt < 0 || rtt > SLOW_MS) return;
      samples = [...samples, { rtt, offset: m.h - m.c - rtt / 2 }].slice(-8);
      const best = samples.reduce((a, b) => (b.rtt < a.rtt ? b : a));
      if (best.offset !== state.offset) set({ offset: best.offset });
    } else if (m.t === 'brief' && m.id === me.id && keys) {
      unseal<Brief>(keys, m.sealed as Sealed).then((brief) => { if (!closed && JSON.stringify(brief) !== JSON.stringify(state.brief)) set({ brief }); }).catch(() => { /* locked to another key */ });
    } else if (m.t === 'view' && num(m.n) && m.n > newest) {
      newest = m.n;
      heardAt = now();
      const view = m.view as View;
      let lost = state.lost;
      if (mine) {
        // A press is kept until the host shows that it has it, even once someone else is up.
        if (view.heard.includes(me.id) || view.beaten.includes(me.id) || view.up === me.id || view.marks[me.id]) mine = null;
        else if (mine.turn !== view.turn || (view.phase !== 'ask' && view.phase !== 'lobby')) {
          // A practice press that the start of the game overtook is not one to report.
          if (!mine.practice) lost++;
          mine = null;
        }
      }
      if (said && (view.turn !== said.turn || view.up !== said.up || view.phase !== said.phase || view.openAt !== said.openAt)) said = null;
      if (wantedPick && (view.phase !== 'pick' || view.asked !== wantedPick.asked)) wantedPick = null;
      if (view.phase !== 'over' && !view.players.some((p) => p.id === me.id)) hello();
      atLeast = Math.max(atLeast, m.n - now());
      // Until a clock reading comes back this is close enough to buzz with.
      if (!samples.length) ping();
      set({ view, live: true, lost, offset: samples.length ? state.offset : atLeast });
    } else if (m.t === 'moved') void check();
    else if (m.t === 'ended' && !closed) { set({ ended: true }); close(); }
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
      // The host's clock may have stepped back, and its views still count.
      newest = 0;
      link = connect(to);
    } catch { /* offline: the next beat tries again */ } finally { checking = false; }
  }
  function close() { closed = true; clearInterval(resend); clearInterval(pings); clearInterval(watch); link.close(); }

  const resend = setInterval(() => {
    if (!up) return;
    if (mine) link.send({ t: 'tap', id: me.id, turn: mine.turn, at: mine.at });
    const { view, guess: sent } = state;
    if (sent && view?.phase === 'ask' && view.turn === sent.turn && view.guessed[me.id] !== sent.n) link.send({ t: 'guess', id: me.id, ...sent });
    if (wantedPick) link.send({ t: 'pick', id: me.id, row: wantedPick.row, level: wantedPick.level });
    if (said) link.send(said.message);
  }, RESEND_MS);
  const pings = setInterval(ping, PING_MS);
  const watch = setInterval(() => {
    const quiet = now() - heardAt;
    if (quiet > QUIET_MS && state.live) set({ live: false });
    if (quiet > STALE_MS) { heardAt = now(); void check(); }
  }, 1000);

  /** Sends the judge's word about what is on the screen now. */
  function say(word: (view: View) => GuestMessage | null) {
    const { view } = state;
    const message = view && view.judge === me.id ? word(view) : null;
    if (!view || !message) return;
    said = { message, turn: view.turn, up: view.up, phase: view.phase, openAt: view.openAt };
    if (up) link.send(message);
  }

  return {
    rule(mark, part) { say((view) => (view.up ? { t: 'rule', id: me.id, turn: view.turn, up: view.up, mark, part } : null)); },
    reveal() { say((view) => ({ t: 'reveal', id: me.id, turn: view.turn })); },
    undo() { say((view) => ({ t: 'undo', id: me.id, turn: view.turn })); },
    open() { say((view) => ({ t: 'open', id: me.id, turn: view.turn })); },
    tap(at) {
      const { view } = state;
      if (!view || (view.phase !== 'ask' && view.phase !== 'lobby') || state.tapped === view.turn) return;
      mine = { turn: view.turn, at: at + state.offset, practice: view.phase === 'lobby' };
      set({ tapped: view.turn });
      if (up) link.send({ t: 'tap', id: me.id, turn: mine.turn, at: mine.at });
    },
    guess(value) {
      const { view } = state;
      if (!view || view.phase !== 'ask') return;
      const sent = { turn: view.turn, value, n: Math.max(now(), (state.guess?.n ?? 0) + 1) };
      set({ guess: sent });
      if (up) link.send({ t: 'guess', id: me.id, ...sent });
    },
    pick(row, level) {
      const { view } = state;
      if (!view || view.phase !== 'pick') return;
      wantedPick = { row, level, asked: view.asked };
      if (up) link.send({ t: 'pick', id: me.id, row, level });
    },
    wake() {
      if (closed) return;
      if (now() - heardAt > QUIET_MS && state.live) set({ live: false });
      if (now() - heardAt > BEAT_MS * 2) void check(); else { hello(); sync(); }
    },
    sleep() { if (up && !closed) link.send({ t: 'away', id: me.id }); },
    close,
  };
}
