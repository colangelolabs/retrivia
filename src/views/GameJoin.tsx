import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { guestRoom, type GuestRoom, type GuestState } from '../lib/gameRoom';
import { cleanCode, games, type Seat } from '../lib/gameServer';
import { oneTap } from '../lib/phone';
import { Bar, FrontBar } from './GameFrame';
import GamePanel, { MyScore, PlayerList, Scores, useScreenOn } from './GamePanel';

// Test copy only: each player on the wall has a seat of its own.
const SEAT_KEY = `retrivia.game.seat${window.location.search}`;
interface Saved { seat: Seat; name: string }
const read = (): Saved | null => { try { return JSON.parse(localStorage.getItem(SEAT_KEY) ?? 'null'); } catch { return null; } };
const write = (s: Saved | null) => { try { if (s) localStorage.setItem(SEAT_KEY, JSON.stringify(s)); else localStorage.removeItem(SEAT_KEY); } catch { /* only a reload is affected */ } };

/** Joining a game with its code and a name. No account is needed. */
export default function GameJoin({ code: given }: { code: string }) {
  const [saved, setSaved] = useState<Saved | null>(() => { const s = read(); return s && (!given || s.seat.code === given) ? s : null; });
  const [code, setCode] = useState(given);
  const [name, setName] = useState(() => read()?.name ?? '');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);

  // The code stays in the form, because a game master's phone keeps its code for the next game.
  const leave = useCallback((why: string) => { setCode((c) => read()?.seat.code ?? c); write(null); setSaved(null); setProblem(why); }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setProblem('');
    try {
      const next = { seat: await games.join(cleanCode(code)), name: name.trim() };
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
          <p className="aside">On a TV or laptop that everyone can see, open <a href="/tv">the TV screen</a> instead.</p>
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

function Playing({ saved, onLeave }: { saved: Saved; onLeave: (why: string) => void }) {
  const [state, setState] = useState<GuestState | null>(null);
  const room = useRef<GuestRoom | null>(null);
  const { seat, name } = saved;
  useScreenOn();

  useEffect(() => {
    const r = guestRoom(games.open, seat.channel, { id: seat.player, name }, () => games.channel(seat), (s) => { if (s) setState(s); else onLeave('That game is over, or the game master removed you.'); });
    room.current = r;
    const wake = () => { if (document.visibilityState === 'visible') r.wake(); else r.sleep(); };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', wake);
    return () => { document.removeEventListener('visibilitychange', wake); window.removeEventListener('online', wake); r.close(); };
  }, [seat, name, onLeave]);

  const view = state?.view;
  if (state?.ended) {
    return (
      <>
        <Bar />
        <main className="screen">
          <h2>Game over</h2>
          <p>The game master has ended the game.{view?.players.length ? ' These were the scores.' : ''}</p>
          <div className="fill">{view && <PlayerList view={{ ...view, phase: 'over', buzzers: {} }} me={seat.player} />}</div>
          <div className="dock"><button className="btn primary" type="button" onClick={() => onLeave('')}>Join another game</button></div>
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
      <Bar>{view && <MyScore view={view} me={seat.player} />}<LeaveButton onLeave={() => onLeave('')} /></Bar>
      <main className="screen">
        {(!state?.live || !view || !inGame) && <p className="notice" role="status">{view && !inGame ? 'Letting you in…' : 'Waiting for the game master’s phone. Is its screen on?'}</p>}
        {view && inGame && (
          <>
            <GamePanel view={view} me={seat.player} seat={seat} offset={state.offset} tapped={state.tapped === view.turn} guess={guess} mayPick={false} onTap={(at) => room.current?.tap(at)} onGuess={(value) => room.current?.guess(value)} onPick={(row, level) => room.current?.pick(row, level)} />
            <Scores view={view} me={seat.player} />
          </>
        )}
      </main>
    </>
  );
}
