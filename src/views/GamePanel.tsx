import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { QuestionWords } from '../components/Question';
import { pointsFor, wordFor, type View } from '../lib/game';
import { games, type Seat } from '../lib/gameServer';
import { Guesses, GuessEntry, type Sent } from './GameGuess';

const EARLY_MS = 500;
/** In the order people join. public/tv.css has the same ones as k0 to k11. */
const PLAYER_COLORS = ['#ff7a5c', '#4fc3ff', '#c3ea5c', '#c99bff', '#ffc93d', '#3fe0ac', '#ff8fc4', '#8fa8ff', '#ff9f3f', '#6fe6ea', '#f2f0ea', '#e0b58a'];
/** Sets --c to a player's color, for what is drawn in it. */
const inColor = (view: View, id: string | null) => ({ '--c': PLAYER_COLORS[Math.max(0, view.players.findIndex((p) => p.id === id)) % PLAYER_COLORS.length] }) as CSSProperties;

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
      {ranked.map((p) => (
        <li key={p.id}>
          <span className="rank">{ranked.findIndex((o) => o.score === p.score) + 1}</span>
          <i className="dot" style={inColor(view, p.id)} />
          <span className="name">{p.name}{p.id === me && ' (you)'}</span>
          <span className={`state ${view.buzzers[p.id]}`}>{wordFor(view, p.id)}</span>
          {children?.(p.id)}
          <span className="n">{p.score}</span>
        </li>
      ))}
    </ol>
  );
}

/**
 * What a player sees and can do, on the host's phone as well as everyone else's. `me` is null for a
 * host who is not playing, who may still choose for the others (`mayPick`). `guess` is for
 * the question that is up.
 */
export default function GamePanel({ view, me, seat, offset, tapped, guess, mayPick, onTap, onGuess, onPick }: {
  view: View; me: string | null; seat: Seat; offset: number; tapped: boolean; guess: Sent | null; mayPick: boolean; onTap: (at: number) => void; onGuess: (value: number) => void; onPick: (row: string, level: number) => void;
}) {
  const now = useHostNow(offset, view.phase === 'ask');
  const [lockedUntil, setLockedUntil] = useState(0);
  const handled = useRef(false);
  const nameOf = (id: string | null) => (id === me ? 'You' : view.players.find((p) => p.id === id)?.name ?? '');
  const q = view.question;
  const shown = q !== null && now >= view.showAt;
  const open = now >= view.openAt;
  const won = view.players.filter((p) => view.players.every((o) => o.score <= p.score));
  const got = view.players.filter((p) => view.marks[p.id] === 'right');
  const gotNames = got.map((p) => nameOf(p.id)).join(' and ');
  const seconds = view.dueAt === null ? null : Math.max(0, Math.ceil((view.dueAt - now) / 1000));

  // On the press itself, not the release. Pressing before the buzzers open costs half a second.
  function press() {
    const at = Date.now();
    if (at + offset < view.openAt) setLockedUntil(at + EARLY_MS);
    else if (at >= lockedUntil) { onTap(at); navigator.vibrate?.(60); }
  }
  const early = now - offset < lockedUntil;

  // A new question or the board is read from the top, wherever the last one was scrolled to.
  useEffect(() => { window.scrollTo(0, 0); }, [view.phase, view.asked]);

  const buzzer = () => {
    if (!me) return view.up && <p className="line" role="status">{nameOf(view.up)} buzzed first{seconds !== null && (seconds ? `: ${seconds}` : '. Time’s up')}</p>;
    const heard = view.heard.includes(me);
    const canPress = !view.up && !view.marks[me] && !tapped && !heard;
    const [look, word, line, more] =
      view.up === me ? seconds === 0 ? ['in', 'Time’s up', 'Did you get it?', mayPick ? 'Mark it below to go on.' : 'The game master decides.'] : ['in', seconds ?? 'Go', 'You’re first. Say your answer!']
      : view.up ? [view.beaten.includes(me) ? 'out' : 'wait', view.beaten.includes(me) ? 'Too late' : 'Wait', seconds === 0 ? `Time’s up for ${nameOf(view.up)}` : `${nameOf(view.up)} buzzed first`, view.beaten.includes(me) ? 'You buzzed too, just after.' : '']
      : view.marks[me] ? ['out', 'Missed', 'You missed this one', 'The others can still buzz.']
      : !canPress ? ['in', 'Buzzed', heard ? 'Checking who was first' : 'Sending it…']
      : early ? ['out', 'Too early', 'Press again when it lights up']
      : open ? ['open', 'Buzz', 'Press when you know it']
      : ['wait', 'Wait', 'It lights up when you can buzz'];
    // A click with no press before it comes from a keyboard or a screen reader.
    return (
      <div className="buzzer">
        <p className="line" role="status">{line}<small>{more}</small></p>
        <button type="button" className={`push ${look}`} aria-label={canPress ? 'Buzz' : String(word)} aria-disabled={!open || !canPress}
          onPointerDown={() => { handled.current = true; if (canPress) press(); }} onClick={() => { if (!handled.current && canPress) press(); handled.current = false; }}>
          <i className="halo" /><i className="rim" /><i className="led" /><i className="well" /><i className="side" /><i className="cap" /><i className="flash" /><span className={`say${typeof word === 'number' ? ' seconds' : ''}`}>{word}</span>
        </button>
      </div>
    );
  };

  return (
    <section className={`qcard game${view.phase === 'ask' && me && view.up === me ? ' mine' : ''}`} style={inColor(view, me)} aria-live="polite">
      <i className="spill" />
      {view.phase === 'lobby' && <p className="question">{me ? `You are in, ${view.players.find((p) => p.id === me)?.name}. The game starts soon.` : 'Waiting for everyone to join.'}</p>}

      {q && view.phase !== 'lobby' && view.phase !== 'over' && (
        <>
          <div className="chiprow"><span className="chip">{q.row}</span><span className="chip plain">{pointsFor(q.level)}</span><span className="count">{view.asked} / {view.total}</span></div>
          {!shown && <p className="question">{q.picture ? 'Get ready: a picture' : q.sound ? 'Get ready to listen' : q.unit ? 'Get ready to guess a number' : 'Get ready'}</p>}
          {/* Loaded while everyone waits, so it is there when the question opens. */}
          {q.picture && <div hidden={!shown}><Picture key={view.asked} seat={seat} picture={q.picture} alt={q.pictureAlt} /></div>}
          {shown && <p className={`question${q.text.length > 90 ? ' long' : ''}`}><QuestionWords text={q.text} /></p>}
        </>
      )}
      {view.phase === 'ask' && (!q?.unit ? buzzer() : me && open && <GuessEntry key={view.turn} unit={q.unit} points={pointsFor(q.level)} sent={guess} onGuess={onGuess} />)}
      {view.answer && view.phase !== 'over' && (
        <div className="answer">
          {view.phase === 'pick' && Object.keys(view.marks).length > 0 && <p className="result" role="status">{!got.length ? 'Nobody got it' : q?.unit ? `Closest: ${gotNames}, ${pointsFor(q.level)} points${got.length > 1 ? ' each' : ''}` : `${gotNames} got it: ${pointsFor(q?.level ?? 0)} points`}</p>}
          <p className="a">{view.answer.answer}</p>
          {view.answer.also.length > 0 && <p className="hook">Also right: {view.answer.also.join(', ')}</p>}
          {view.answer.note && <p className="hook">{view.answer.note}</p>}
          {view.answer.credit && <p className="credit">{view.answer.credit}</p>}
          {view.phase === 'judge' && <Guesses view={view} nameOf={nameOf} />}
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
      {view.phase === 'over' && <p className="question">{won.length === 1 ? `${nameOf(won[0].id)} ${won[0].id === me ? 'win' : 'wins'}!` : won.length ? 'It’s a tie!' : 'The game is over.'}</p>}
    </section>
  );
}
