import { useEffect, useRef, useState, type ReactNode } from 'react';
import { BUZZER_WORDS, pointsFor, type View } from '../lib/game';
import { games, type Seat } from '../lib/gameServer';

const EARLY_MS = 500;

/** Keeps the screen on while a game is open, where the browser can. */
export function useScreenOn() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    const ask = () => { if (document.visibilityState === 'visible') navigator.wakeLock?.request('screen').then((l) => { lock = l; }).catch(() => {}); };
    ask();
    document.addEventListener('visibilitychange', ask);
    return () => { document.removeEventListener('visibilitychange', ask); void lock?.release(); };
  }, []);
}

/** The time on the host's clock, often enough for a countdown while `running`. */
function useHostNow(offset: number, running: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    setNow(Date.now());
    const t = window.setInterval(() => setNow(Date.now()), 50);
    return () => window.clearInterval(t);
  }, [running]);
  return (running ? now : Date.now()) + offset;
}

function Picture({ seat, picture, alt }: { seat: Seat; picture: string; alt: string }) {
  const [src, setSrc] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    games.media(seat, picture).then((s) => { if (live) setSrc(s); }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [seat, picture]);
  if (failed) return <p className="msg err">The picture did not load. Look at the TV.</p>;
  return src ? <img className="gamepicture" src={src} alt={alt} /> : null;
}

export function Scores({ view, me, children }: { view: View; me: string | null; children?: (id: string) => ReactNode }) {
  const ranked = [...view.players].sort((a, b) => b.score - a.score);
  return (
    <ol className="board" aria-label="Scores">
      {ranked.map((p, i) => (
        <li key={p.id}>
          <span className="rank">{i + 1}</span>
          <span className="name">{p.name}{p.id === me && ' (you)'}</span>
          <span className={`state ${view.buzzers[p.id]}`}>{BUZZER_WORDS[view.buzzers[p.id]]}</span>
          {children?.(p.id)}
          <span className="n">{p.score}</span>
        </li>
      ))}
    </ol>
  );
}

/**
 * What a player sees and can do, on the host's phone as well as everyone else's. `me` is null for a
 * host who is not playing, who may still choose for the others (`mayPick`).
 */
export default function GamePanel({ view, me, seat, offset, tapped, mayPick, onTap, onPick }: {
  view: View; me: string | null; seat: Seat; offset: number; tapped: boolean; mayPick: boolean; onTap: (at: number) => void; onPick: (row: string, level: number) => void;
}) {
  const now = useHostNow(offset, view.phase === 'ask');
  const [lockedUntil, setLockedUntil] = useState(0);
  const handled = useRef(false);
  const nameOf = (id: string | null) => (id === me ? 'You' : view.players.find((p) => p.id === id)?.name ?? '');
  const q = view.question;
  const shown = q !== null && now >= view.showAt;
  const open = now >= view.openAt;
  const seconds = view.dueAt === null ? null : Math.max(0, Math.ceil((view.dueAt - now) / 1000));

  // On the press itself, not the release. Pressing before the buzzers open costs half a second.
  function press() {
    const at = Date.now();
    if (tapped || (me && view.heard.includes(me))) return;
    if (at + offset < view.openAt) setLockedUntil(at + EARLY_MS);
    else if (at >= lockedUntil) { onTap(at); navigator.vibrate?.(60); }
  }
  const early = now - offset < lockedUntil;

  const buzzer = () => {
    if (!me) return null;
    if (view.up) return <p className={`upnow${view.up === me ? ' me' : ''}`} role="status">{view.up === me ? 'Say your answer!' : `${nameOf(view.up)} buzzed first`}{view.beaten.includes(me) && <small>You buzzed too, just after.</small>}{seconds === 0 ? <><b className="timeup">Time’s up</b><small>The game master decides if it was right.</small></> : seconds !== null && <b>{seconds}</b>}</p>;
    if (view.marks[me]) return <p className="upnow" role="status">You missed this one<small>{view.players.some((p) => !view.marks[p.id]) ? 'The others can still buzz.' : 'Nobody is left to buzz.'}</small></p>;
    const heard = view.heard.includes(me);
    const sent = tapped || heard;
    const [word, why] = sent ? ['Buzzed', heard ? 'Checking who was first' : 'Sending it…'] : early ? ['Too early', 'Press again when this turns red'] : open ? ['Buzz', ''] : ['Wait', 'This turns red when you can buzz'];
    // A click with no press before it comes from a keyboard or a screen reader.
    return <button type="button" className={`buzzer${open ? ' open' : ''}${sent ? ' sent' : early ? ' early' : ''}`} aria-disabled={!open || sent} onPointerDown={() => { handled.current = true; press(); }} onClick={() => { if (!handled.current) press(); handled.current = false; }}>{word}{why && <small>{why}</small>}</button>;
  };

  return (
    <section className="qcard game" aria-live="polite">
      {view.phase === 'lobby' && <p className="question">{me ? `You are in, ${view.players.find((p) => p.id === me)?.name}. The game starts soon.` : 'Waiting for everyone to join.'}</p>}

      {q && view.phase !== 'lobby' && view.phase !== 'over' && (
        <>
          <div className="chiprow"><span className="chip">{q.row}</span><span className="chip plain">{pointsFor(q.level)}</span><span className="count">{view.asked} / {view.total}</span></div>
          {!shown && <p className="question">{q.picture ? 'Get ready: a picture' : q.sound ? 'Get ready to listen' : 'Get ready'}</p>}
          {/* Loaded while everyone waits, so it is there when the question opens. */}
          {q.picture && <div hidden={!shown}><Picture key={view.asked} seat={seat} picture={q.picture} alt={q.pictureAlt} /></div>}
          {shown && <p className={`question${q.text.length > 90 ? ' long' : ''}`}>{q.text}</p>}
        </>
      )}
      {view.phase === 'ask' && buzzer()}
      {view.answer && view.phase !== 'over' && (
        <div className="answer">
          <p className="a">{view.answer.answer}</p>
          {view.answer.also.length > 0 && <p className="hook">Also right: {view.answer.also.join(', ')}</p>}
          {view.answer.note && <p className="hook">{view.answer.note}</p>}
          {view.answer.credit && <p className="credit">{view.answer.credit}</p>}
        </div>
      )}

      {view.phase === 'pick' && view.asked < view.total && (
        <div className="stack tight">
          <p className="verdict">{view.picker === me ? 'Your turn to choose' : `${nameOf(view.picker)} chooses`}</p>
          {(view.picker === me || mayPick) && view.board.filter((r) => r.left.some(Boolean)).map((r) => (
            <div key={r.row} className="pickrow">
              <span>{r.row}</span>
              {r.left.map((n, i) => <button key={i} type="button" className="btn" disabled={!n} aria-label={`${r.row} for ${pointsFor(i + 1)}`} onClick={() => onPick(r.row, i + 1)}>{pointsFor(i + 1)}</button>)}
            </div>
          ))}
        </div>
      )}
      {view.phase === 'pick' && view.asked === view.total && <p className="verdict">That was the last question</p>}
      {view.phase === 'over' && <p className="question">{view.players.length ? `${nameOf([...view.players].sort((a, b) => b.score - a.score)[0].id)} ${[...view.players].sort((a, b) => b.score - a.score)[0].id === me ? 'win' : 'wins'}!` : 'The game is over.'}</p>}
    </section>
  );
}
