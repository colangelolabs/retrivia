import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { guestRoom, type GuestRoom, type GuestState } from '../lib/gameRoom';
import { cleanCode, games, type Seat } from '../lib/gameServer';
import { oneTap } from '../lib/phone';
import { Bar, FrontBar, HomeCheck } from './GameFrame';
import { OLD_MS } from './GameHost';
import GamePanel, { MyScore, PlayerList, Scores, useScreenOn } from './GamePanel';

// Test copy only: each player on the wall has a seat of its own.
const SEAT_KEY = `retrivia.game.seat${window.location.search}`;
/** `at` is when this phone joined, `over` is set once the host has ended the game, and `left` once the player has left it. */
interface Saved { seat: Seat; name: string; at?: number; over?: boolean; left?: boolean }
const read = (): Saved | null => { try { return JSON.parse(localStorage.getItem(SEAT_KEY) ?? 'null'); } catch { return null; } };
const write = (s: Saved | null) => { try { if (s) localStorage.setItem(SEAT_KEY, JSON.stringify(s)); else localStorage.removeItem(SEAT_KEY); } catch { /* only a reload is affected */ } };

/** The seat in a game that may still be on, for the front page to lead back to. */
export const lastSeat = () => { const s = read(); return s && !s.over && !s.left && Date.now() - (s.at ?? 0) < OLD_MS ? s : null; };

/** Joining a game with its code and a name. No account is needed. */
export default function GameJoin({ code: given }: { code: string }) {
  const [saved, setSaved] = useState<Saved | null>(() => { const s = read(); return s && !s.over && !s.left && (!given || s.seat.code === given) ? s : null; });
  const [code, setCode] = useState(() => { const s = read(); return given || (s?.over || s?.left ? s.seat.code : ''); });
  const [name, setName] = useState(() => read()?.name ?? '');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);

  // The code stays in the form, because a game master's phone keeps its code for the next game. A newer game's seat, from another tab, stays too.
  // The seat is kept, so that a player who comes back is the same player, whatever name they give then.
  const leave = useCallback((left: Seat, why: string) => { setCode(left.code); const s = read(); if (s?.seat.seat === left.seat) write({ ...s, left: true }); setSaved(null); setProblem(why); }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setProblem('');
    try {
      const wanted = cleanCode(code);
      const before = read();
      // The old seat has no channel once the game has ended or the player was removed. A failure here is shown, not taken for that.
      const channel = before && before.seat.code === wanted ? await games.channel(before.seat) : null;
      const next = { seat: before && channel ? { ...before.seat, channel } : await games.join(wanted), name: name.trim(), at: Date.now() };
      write(next); setSaved(next);
    } catch (err) { setProblem(err instanceof Error ? err.message : 'Something went wrong. Try again.'); } finally { setBusy(false); }
  }

  if (saved) return <Playing key={saved.seat.seat} saved={saved} onLeave={leave} />;
  return (
    <>
      <FrontBar />
      <form className="screen" onSubmit={submit}>
        <div className="fill">
          <h2>Join a game</h2>
          <label htmlFor="join-code">Code<input type="text" id="join-code" required autoComplete="off" autoCapitalize="characters" maxLength={16} value={code} onChange={(e) => setCode(e.target.value)} /></label>
          <label htmlFor="join-name">Your name<input type="text" id="join-name" required autoComplete="nickname" maxLength={16} value={name} onChange={(e) => setName(e.target.value)} /></label>
          {problem && <p className="msg err" role="alert">{problem}</p>}
          <p className="aside">On a TV or laptop that everyone can see, open <a href="/tv">the TV screen</a> instead. <a href="#tv-setup">How to set up the TV</a></p>
        </div>
        <div className="dock"><button className="btn primary" type="submit" disabled={busy || !cleanCode(code) || !name.trim()}>Join</button></div>
      </form>
    </>
  );
}

/** Asks once more, because it sits where a thumb may land. */
function LeaveButton({ onLeave }: { onLeave: () => void }) {
  const [sure, setSure] = useState(false);
  const [once] = useState(() => oneTap());
  useEffect(() => {
    if (!sure) return;
    const t = window.setTimeout(() => setSure(false), 4000);
    return () => window.clearTimeout(t);
  }, [sure]);
  return <button className="barbtn" type="button" onClick={() => once(() => (sure ? onLeave() : setSure(true)))}>{sure ? 'Tap again to leave' : 'Leave'}</button>;
}

function Playing({ saved, onLeave }: { saved: Saved; onLeave: (left: Seat, why: string) => void }) {
  const [state, setState] = useState<GuestState | null>(null);
  /** Whether the way home has been pressed, which is asked about first. */
  const [leaving, setLeaving] = useState(false);
  const room = useRef<GuestRoom | null>(null);
  /** Shown for a few seconds after a press that never reached the game master's phone. */
  const [dropped, setDropped] = useState(false);
  const { seat, name } = saved;
  useScreenOn();

  useEffect(() => {
    const r = guestRoom(games.open, seat.channel, { id: seat.player, name }, () => games.channel(seat), (s) => { if (s) setState(s); else onLeave(seat, 'That game is over, or the game master removed you.'); });
    room.current = r;
    const wake = () => { if (document.visibilityState === 'visible') r.wake(); else r.sleep(); };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', wake);
    return () => { document.removeEventListener('visibilitychange', wake); window.removeEventListener('online', wake); r.sleep(); r.close(); };
  }, [seat, name, onLeave]);

  const view = state?.view;
  const ended = !!state?.ended;
  const lost = state?.lost ?? 0;
  useEffect(() => {
    if (!lost) return;
    setDropped(true);
    const t = window.setTimeout(() => setDropped(false), 5000);
    return () => window.clearTimeout(t);
  }, [lost]);
  // Another tab may have joined a newer game since, and its seat stays.
  useEffect(() => { if (ended && read()?.seat.seat === seat.seat) write({ ...saved, over: true }); }, [ended, saved, seat]);
  // The question is never in the way of a buzz.
  useEffect(() => { setLeaving(false); }, [view?.phase, view?.up, view?.turn, ended]);

  if (leaving) {
    return (
      <>
        <Bar onHome={() => setLeaving(true)} />
        <HomeCheck onStay={() => setLeaving(false)}><p>The game goes on without you. You keep your place and your points, and <b>Back to your game</b> on the home screen brings you back in.</p></HomeCheck>
      </>
    );
  }
  if (ended) {
    return (
      <>
        <Bar />
        <main className="screen">
          <h2>Game over</h2>
          <p>The game master has ended the game.{view?.players.length ? ' These were the scores.' : ''}</p>
          <div className="fill">{view && <PlayerList view={{ ...view, phase: 'over', buzzers: {} }} me={seat.player} />}</div>
          <div className="dock"><button className="btn primary" type="button" onClick={() => onLeave(seat, '')}>Join another game</button></div>
        </main>
      </>
    );
  }
  const sent = state?.guess?.turn === view?.turn ? state?.guess : null;
  const known = view?.guessed[seat.player];
  const guess = sent ? { value: sent.value, arrived: known === sent.n } : known === undefined ? null : { value: null, arrived: true };
  const inGame = view?.players.some((p) => p.id === seat.player);
  return (
    <>
      <Bar onHome={() => setLeaving(true)}>{view && <MyScore view={view} me={seat.player} />}<LeaveButton onLeave={() => onLeave(seat, '')} /></Bar>
      <main className="screen">
        {/* While a question is up the buzzer says it, so that nothing moves under a thumb. */}
        {(!view || !inGame || (!state?.live && (view.phase !== 'ask' || !!view.question?.unit))) && <p className="notice" role="status">{view && !inGame ? 'Letting you in…' : 'Waiting for the game master’s phone. Is its screen on?'}</p>}
        {dropped && <p className="toast" role="alert">Your last press didn’t get through.</p>}
        {view && inGame && (
          <>
            <GamePanel view={view} me={seat.player} seat={seat} offset={state.offset} tapped={state.tapped === view.turn} guess={guess} host={false} choosing={false} weak={!state.live}
              judging={view.judge === seat.player ? { brief: state.brief, onRule: (mark, part) => room.current?.rule(mark, part), onReveal: () => room.current?.reveal(), onUndo: () => room.current?.undo(), onOpen: () => room.current?.open() } : undefined} onTap={(at) => room.current?.tap(at)} onGuess={(value) => room.current?.guess(value)} onPick={(row, level) => room.current?.pick(row, level)} />
            <Scores view={view} me={seat.player} extra={view.judge === seat.player ? 180 : 0} />
          </>
        )}
      </main>
    </>
  );
}
