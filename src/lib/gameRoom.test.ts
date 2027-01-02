import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { endGo, join, judge, LEAD_MS, newGame, reveal, SETTLE_MS, start, type Game, type Question } from './game';
import { AWAY_MS, BEAT_MS, guestRoom, hostRoom, QUIET_MS, readGuestMessage, STALE_MS, type GuestRoom, type GuestState, type HostRoom, type HostState, type OpenLink } from './gameRoom';

// A pretend network: every message takes time, some are lost, and any device can be cut off.
interface Wire { channel: string; get(m: unknown): void; delay: () => number; loss: number; cut: boolean }
let wires: Wire[] = [];
let seed = 1;
const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

function network(wire: { delay: () => number; loss?: number; cut?: boolean }): OpenLink {
  return (channel, onMessage, onUp) => {
    const w: Wire = { channel, get: onMessage, delay: wire.delay, get loss() { return wire.loss ?? 0; }, get cut() { return wire.cut ?? false; } } as Wire;
    wires.push(w);
    setTimeout(() => onUp(true), 1);
    return {
      send(m) {
        const text = JSON.stringify(m);
        for (const to of wires) {
          if (to === w || to.channel !== channel) continue;
          if (w.cut || random() < w.loss || random() < to.loss) continue;
          setTimeout(() => { if (wires.includes(to) && !to.cut) to.get(JSON.parse(text)); }, w.delay() + to.delay());
        }
      },
      close() { wires = wires.filter((x) => x !== w); },
    };
  };
}

const q = (id: string, level: number): Question => ({ id, row: 'Row', level, text: id, answer: `SECRET ${id}`, also: [], note: '', picture: null, pictureAlt: '', sound: null, credit: '' });
interface Phone { id: string; room: GuestRoom; state: GuestState | null; clock: () => number; wire: { delay: () => number; loss?: number; cut?: boolean } }
let host: HostRoom; let hostNow: HostState; let phones: Phone[];

function addPhone(i: number, skew: number, wire: Phone['wire'], channel = 'c1', reseat: () => Promise<string | null> = async () => 'c1'): Phone {
  const clock = () => Date.now() + skew;
  const phone = { id: `p${i}`, state: null, clock, wire } as unknown as Phone;
  phone.room = guestRoom(network(wire), channel, { id: `p${i}`, name: `P${i}` }, reseat, (s) => { phone.state = s; }, clock);
  phones.push(phone);
  return phone;
}
const hostWire = { delay: () => 20 + random() * 20, cut: false };
function openHost(game: Game) { host = hostRoom(network(hostWire), 'c1', game, null, (s) => { hostNow = s; }); }
/** Whoever's turn it is chooses. */
const choose = () => phones.find((p) => p.id === hostNow.game.picker)!.room.pick('Row', 1);
const run = async (ms: number) => { for (let t = 0; t < ms; t += 5) { vi.advanceTimersByTime(5); await Promise.resolve(); } };
const RULES = { losePoints: false, answerMs: 5000 };

beforeEach(() => { vi.useFakeTimers({ now: 1_800_000_000_000 }); wires = []; phones = []; seed = 7; hostWire.cut = false; });
afterEach(() => { host.close(); phones.forEach((p) => p.room.close()); vi.useRealTimers(); });

describe('twelve phones with different clocks and connections', () => {
  beforeEach(async () => {
    openHost(newGame('Test', [q('a', 1), q('b', 1), q('c', 1)], RULES));
    // Clocks up to an hour out, delays from 20 to 300 ms each way, and one message in twenty lost.
    for (let i = 0; i < 12; i++) addPhone(i, (i - 6) * 600_000 + i * 37, { delay: () => 10 + i * 12 + random() * 15, loss: 0.05 });
    await run(12_000);
  });

  it('lets everyone in and agrees on the time', () => {
    expect(hostNow.game.players).toHaveLength(12);
    for (const p of phones) expect(Math.abs(p.clock() + p.state!.offset - Date.now())).toBeLessThan(25);
  });

  it('names the first of twelve near-simultaneous presses, whatever the connections', async () => {
    host.act((g) => start(g, () => 0));
    // Two lost messages in a row delay the board until the next beat.
    await run(BEAT_MS + 1000);
    choose();
    await run(LEAD_MS + 2500);
    expect(hostNow.game.phase).toBe('ask');
    // The phone with the slowest connection taps first, and each faster one 60 ms after it.
    for (const p of [...phones].reverse()) { p.room.tap(p.clock()); await run(60); }
    await run(SETTLE_MS + 800);
    expect(hostNow.view.up).toBe('p11');
    expect(phones.every((p) => p.state!.view!.up === 'p11')).toBe(true);
    expect(JSON.stringify(phones.map((p) => p.state))).not.toContain('SECRET');
    host.act(reveal); host.act((g, t) => judge(g, 'right', t));
    await run(5000);
    expect(phones[3].state!.view!.players.find((p) => p.id === 'p11')!.score).toBe(100);
    expect(phones[3].state!.view!.answer!.answer).toBe('SECRET a');
  });

  it('only lets the player whose turn it is choose', async () => {
    host.act((g) => start(g, () => 0));
    await run(5000);
    phones.find((p) => p.state!.view!.picker !== p.id)!.room.pick('Row', 1);
    await run(3000);
    expect(hostNow.game.phase).toBe('pick');
  });

  it('counts a tap made while the phone was cut off for a moment', async () => {
    host.act((g) => start(g, () => 0));
    await run(5000);
    choose();
    await run(LEAD_MS + 3000);
    phones[2].wire.cut = true;
    phones[2].room.tap(phones[2].clock());
    await run(900);
    phones[2].wire.cut = false;
    await run(2000);
    expect(hostNow.view.up).toBe('p2');
  });

  it('owns up to a press that never reached the host', async () => {
    host.act((g) => start(g, () => 0));
    await run(5000);
    choose();
    await run(LEAD_MS + 3000);
    phones[2].wire.cut = true;
    phones[2].room.tap(phones[2].clock());
    phones[1].room.tap(phones[1].clock());
    await run(SETTLE_MS + 500);
    host.act((g, t) => endGo(g, t));
    phones[2].wire.cut = false;
    await run(BEAT_MS + 1000);
    expect(phones[2].state!.lost).toBe(1);
    expect(phones[1].state!.lost).toBe(0);
  });

  it('carries on after the host reloads', async () => {
    host.act((g) => start(g, () => 0));
    await run(5000);
    const saved = JSON.parse(JSON.stringify(hostNow.game)) as Game;
    host.close();
    await run(3000);
    openHost(saved);
    await run(5000);
    choose();
    await run(3000);
    expect(hostNow.game).toMatchObject({ phase: 'ask', turn: 1 });
    expect(hostNow.game.players).toHaveLength(12);
  });

  it('says so when the host is gone, and recovers', async () => {
    hostWire.cut = true;
    await run(QUIET_MS + 1500);
    expect(phones.every((p) => p.state!.live === false)).toBe(true);
    await run(STALE_MS);
    expect(phones.every((p) => p.state!.live === false)).toBe(true);
    hostWire.cut = false;
    await run(STALE_MS + 3000);
    expect(phones.every((p) => p.state!.live)).toBe(true);
  });
});

describe('a game saved by an older version of the page', () => {
  it('opens without what was added since', () => {
    const { guesses: _, ...old } = start(join(newGame('Test', [q('a', 1)], RULES), 'p0', 'P0'));
    openHost(old as Game);
    expect(hostNow.view).toMatchObject({ phase: 'pick', guessed: {} });
  });
});

describe('a closest guess on lossy connections', () => {
  it('arrives, and so does a change to it', async () => {
    openHost(newGame('Test', [{ ...q('a', 1), closest: { number: 100, unit: 'feet' } }], RULES));
    for (let i = 0; i < 6; i++) addPhone(i, i * 1000, { delay: () => 40, loss: 0.3 });
    await run(12_000);
    host.act((g) => start(g, () => 0));
    await run(BEAT_MS * 3);
    choose();
    await run(LEAD_MS + BEAT_MS * 2);
    phones.forEach((p, i) => p.room.guess(200 + i));
    await run(300);
    phones[5].room.guess(101);
    await run(6000);
    expect(phones.map((p) => hostNow.game.guesses[p.id].value)).toEqual([200, 201, 202, 203, 204, 101]);
    expect(JSON.stringify(phones.map((p) => p.state!.view))).not.toMatch(/"value"|SECRET/);
    host.act(reveal);
    await run(6000);
    expect(phones.every((p) => p.state!.view!.results![0].id === 'p5')).toBe(true);
  });
});

describe('a phone that comes and goes', () => {
  beforeEach(async () => {
    openHost(newGame('Test', [q('a', 1)], RULES));
    addPhone(1, 0, { delay: () => 30 });
    addPhone(2, -3_600_000, { delay: () => 30 });
    await run(3000);
  });
  const shown = () => hostNow.view.buzzers;

  it('is shown as not connected at once when it leaves, and as ready when it is back', async () => {
    phones[0].room.sleep();
    await run(100);
    expect(shown()).toEqual({ p1: 'away', p2: 'ready' });
    phones[0].room.wake();
    await run(200);
    expect(shown().p1).toBe('ready');
  });
  it('is shown as not connected when it goes silent', async () => {
    phones[1].wire.cut = true;
    await run(AWAY_MS + BEAT_MS);
    expect(shown()).toEqual({ p1: 'ready', p2: 'away' });
  });
  it('is shown as not connected when it left before the host reloaded', async () => {
    const saved = JSON.parse(JSON.stringify(hostNow.game)) as Game;
    host.close();
    phones[1].wire.cut = true;
    openHost(saved);
    await run(3000);
    expect(shown()).toEqual({ p1: 'ready', p2: 'ready' });
    await run(AWAY_MS + BEAT_MS);
    expect(shown()).toEqual({ p1: 'ready', p2: 'away' });
  });
  it('still buzzes when no clock reading ever came back', async () => {
    host.close();
    const pongless: OpenLink = (channel, onMessage, onUp) => { const l = network(hostWire)(channel, onMessage, onUp); return { ...l, send: (m) => { if (m.t !== 'pong') l.send(m); } }; };
    wires = []; phones.forEach((p) => p.room.close()); phones = [];
    host = hostRoom(pongless, 'c1', newGame('Test', [q('a', 1)], RULES), null, (s) => { hostNow = s; });
    addPhone(3, -3_600_000, { delay: () => 30 });
    await run(3000);
    host.act((g) => start(g, () => 0));
    await run(500);
    choose();
    await run(LEAD_MS + 500);
    phones[0].room.tap(phones[0].clock());
    await run(SETTLE_MS + 500);
    expect(hostNow.view.up).toBe('p3');
  });
  it('gets the game again after the host has been in another app', async () => {
    host.wake();
    host.act((g) => start(g, () => 0));
    await run(500);
    expect(phones.every((p) => p.state!.view!.phase === 'pick')).toBe(true);
  });
});

describe('removing a player', () => {
  it('moves everyone else to a new channel and leaves the removed phone out', async () => {
    let now = 'c1';
    openHost(newGame('Test', [q('a', 1)], RULES));
    addPhone(1, 0, { delay: () => 30 }, 'c1', async () => now);
    addPhone(2, 0, { delay: () => 30 }, 'c1', async () => null);
    await run(6000);
    now = 'c2';
    host.moveWithout('p2', 'c2');
    await run(6000);
    expect(phones[1].state).toBeNull();
    expect(phones[0].state).toMatchObject({ live: true });
    expect(hostNow.game.players.map((p) => p.id)).toEqual(['p1']);
  });
});

describe('ending the game', () => {
  it('tells every phone at once, with the last scores still there, and says nothing after that', async () => {
    openHost(newGame('Test', [q('a', 1)], RULES));
    addPhone(1, 0, { delay: () => 30 });
    addPhone(2, 90_000, { delay: () => 120 });
    await run(6000);
    host.end();
    host.close();
    await run(400);
    for (const p of phones) expect(p.state).toMatchObject({ ended: true, view: { players: [{ id: 'p1' }, { id: 'p2' }] } });
    const last = phones.map((p) => p.state);
    await run(20_000);
    expect(phones.map((p) => p.state)).toEqual(last);
    expect(wires).toHaveLength(0);
  });
  it('reaches a phone that lost the first message', async () => {
    const wire = { delay: () => 20, cut: false };
    openHost(newGame('Test', [q('a', 1)], RULES));
    addPhone(1, 0, wire);
    await run(6000);
    wire.cut = true;
    host.end();
    await run(200);
    expect(phones[0].state!.ended).toBe(false);
    wire.cut = false;
    await run(1200);
    expect(phones[0].state!.ended).toBe(true);
  });
  it('is found out from the server by a phone that heard nothing', async () => {
    let now: string | null = 'c1';
    const wire = { delay: () => 20, cut: false };
    openHost(newGame('Test', [q('a', 1)], RULES));
    addPhone(1, 0, wire, 'c1', async () => now);
    await run(6000);
    wire.cut = true; now = null;
    host.end();
    await run(3000);
    wire.cut = false;
    await run(STALE_MS);
    expect(phones[0].state).toBeNull();
  });
});

describe('messages from outside', () => {
  it('drops anything malformed', () => {
    for (const bad of [null, 5, 'hi', {}, { t: 'hi', id: 'x' }, { t: 'hi', id: 'x', name: 'n'.repeat(500) }, { t: 'tap', id: 'x', turn: '1', at: 1 }, { t: 'tap', id: 'x', turn: 1, at: NaN }, { t: 'pick', id: 'x', row: {}, level: 1 }, { t: 'view', id: 'x' }]) {
      expect(readGuestMessage(bad)).toBeNull();
    }
  });
});

describe('a player as judge', () => {
  // Real time: the browser's key functions do not run on a pretend clock.
  const wait = async (ok: () => boolean) => { for (let i = 0; i < 400 && !ok(); i++) await new Promise((r) => setTimeout(r, 20)); expect(ok()).toBe(true); };

  it('is sent the answer on their phone alone, and rules from there', async () => {
    vi.useRealTimers();
    const heard: string[] = [];
    const quick = { delay: () => 1 };
    openHost(newGame('Test', [q('a', 1), q('b', 1)], { ...RULES, judging: true }));
    network(quick)('c1', (m) => heard.push(JSON.stringify(m)), () => {});
    for (let i = 0; i < 3; i++) addPhone(i, 0, quick);
    await wait(() => hostNow.game.players.length === 3);
    host.act((g) => start(g, () => 0));
    await wait(() => phones[0].state?.view?.phase === 'pick');
    choose();
    await wait(() => hostNow.game.judge !== null);
    const judge = phones.find((p) => p.id === hostNow.game.judge)!;
    const other = phones.find((p) => p !== judge && p.id !== hostNow.game.picker)!;
    await wait(() => judge.state?.brief?.answer.startsWith('SECRET') === true);
    expect(phones.filter((p) => p !== judge).map((p) => p.state?.brief)).toEqual([null, null]);
    expect(heard.join()).not.toContain('SECRET');

    await wait(() => Date.now() >= hostNow.game.openAt && other.state?.view?.turn === hostNow.game.turn);
    other.room.tap(Date.now());
    await wait(() => judge.state?.view?.up === other.id);
    // Only the judge's word counts, and showing the answer cannot get in ahead of someone who has buzzed.
    other.room.rule('right');
    judge.room.reveal();
    judge.room.rule('wrong');
    await wait(() => hostNow.game.marks[other.id] === 'wrong');
    expect(hostNow.game.phase).toBe('ask');
    await wait(() => judge.state?.view?.undo === true);
    judge.room.undo();
    await wait(() => hostNow.game.up === other.id);
    await wait(() => judge.state?.view?.up === other.id);
    judge.room.rule('right');
    await wait(() => hostNow.game.marks[other.id] === 'right');
    expect(hostNow.game.players.find((p) => p.id === other.id)?.score).toBe(100);
  }, 30_000);
});
