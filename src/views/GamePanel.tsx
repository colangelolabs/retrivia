import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { QuestionWords } from '../components/Question';
import { earned, pointsFor, wordFor, type Mark, type Part, type View } from '../lib/game';
import type { Brief } from '../lib/gameRoom';
import { games, type Seat } from '../lib/gameServer';
import { useRoom } from './GameFrame';
import { Guesses, GuessEntry, type Sent } from './GameGuess';
import { MathText } from '../components/MathText';
import { plainMath } from '../lib/math';

const EARLY_MS = 250;
/** In the order people join. public/tv.css has the same ones as k0 to k11. */
const PLAYER_COLORS = ['#ff7a5c', '#4fc3ff', '#c3ea5c', '#c99bff', '#ffc93d', '#3fe0ac', '#ff8fc4', '#8fa8ff', '#ff9f3f', '#6fe6ea', '#f2f0ea', '#e0b58a'];
/** Sets --c to a player's color, for what is drawn in it. */
export const inColor = (view: View, id: string | null) => ({ '--c': PLAYER_COLORS[Math.max(0, view.players.findIndex((p) => p.id === id)) % PLAYER_COLORS.length] }) as CSSProperties;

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

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
/** A score that counts up or down to where it is now. */
function Count({ to }: { to: number }) {
  const [shown, setShown] = useState(to);
  const from = useRef(to);
  useEffect(() => {
    const start = from.current;
    if (start === to) return;
    if (still()) { from.current = to; setShown(to); return; }
    const at = Date.now();
    const t = window.setInterval(() => {
      const part = Math.min(1, (Date.now() - at) / 700);
      from.current = part < 1 ? Math.round((start + (to - start) * (1 - (1 - part) ** 3)) / 10) * 10 : to;
      setShown(from.current);
      if (part === 1) window.clearInterval(t);
    }, 50);
    return () => window.clearInterval(t);
  }, [to]);
  return <>{shown}</>;
}

/** Sparks in every player's color, for whoever won the game. */
function Burst() {
  return <div className="burst" aria-hidden="true">{Array.from({ length: 28 }, (_, i) => <i key={i} style={{ '--c': PLAYER_COLORS[i % PLAYER_COLORS.length], '--x': `${Math.cos(i * 2.4) * (60 + (i * i * 5) % 31 * 4)}px`, '--y': `${Math.sin(i * 2.4) * (50 + (i * i * 5) % 31 * 4)}px`, '--r': `${i * 67}deg` } as CSSProperties} />)}</div>;
}

/** My own points, for the top of the screen, because the list of everyone's is not always there. */
export function MyScore({ view, me }: { view: View; me: string | null }) {
  const player = view.players.find((p) => p.id === me);
  return player && view.phase !== 'lobby' ? <span className="myscore" aria-label={`Your points: ${player.score}`}><i className="dot" style={inColor(view, me)} /><Count to={player.score} /></span> : null;
}

/** Everyone, best first, in two columns when there are many. `children` adds a button or two for each. */
export function PlayerList({ view, me, onName }: { view: View; me: string | null; onName?: (id: string) => void }) {
  const ranked = [...view.players].sort((a, b) => b.score - a.score);
  const two = ranked.length > 3;
  return (
    <ol className={`board${two ? ' two' : ''}${view.phase === 'ask' ? ' asking' : ''}${view.phase === 'lobby' && ranked.length > 6 ? ' names' : ''}`} aria-label="Scores">
      {ranked.map((p) => (
        <li key={p.id} className={onName ? 'tappable' : undefined} onClick={onName && (() => onName(p.id))}>
          <span className="rank">{ranked.findIndex((o) => o.score === p.score) + 1}</span>
          <i className="dot" style={inColor(view, p.id)} />
          <span className="name">{p.id !== me ? p.name : two ? 'You' : `${p.name} (you)`}</span>
          <span className={`state ${view.buzzers[p.id]}`}>{two && view.buzzers[p.id] === 'first' ? 'First' : wordFor(view, p.id)}</span>
          <span className="n"><Count to={p.score} /></span>
        </li>
      ))}
    </ol>
  );
}

/** What everyone's buzzer is doing, on one line, for a screen without room for the list. A lamp is lit while its player can still press. */
function Lamps({ view, me }: { view: View; me: string | null }) {
  return (
    <ul className="lamps" aria-label="Buzzers">
      {view.players.map((p) => (
        <li key={p.id} className={view.buzzers[p.id]} style={inColor(view, p.id)} aria-label={`${p.id === me ? 'You' : p.name}: ${wordFor(view, p.id)}`}><span aria-hidden="true">{p.id === me ? 'You' : [...p.name].slice(0, 2).join('')}</span></li>
      ))}
    </ul>
  );
}

/** The players under a game's screen. Where there is no room for the list, a question still shows their buzzers, and other screens leave them out. */
export function Scores({ view, me, extra = 0, onName }: { view: View; me: string | null; extra?: number; onName?: (id: string) => void }) {
  const { height, keys, wide } = useRoom();
  const n = view.players.length;
  const list = (n > 3 ? Math.ceil(n / 2) : n) * 34;
  const rows = view.board.filter((r) => r.left.some(Boolean)).length;
  const choosing = view.phase === 'pick' && view.asked < view.total;
  // What the rest of the screen takes at least.
  const rest = view.phase === 'ask' ? (view.question?.picture ? 580 : 490) + extra : view.phase === 'judge' ? 9999 : choosing ? Math.max(250 + rows * 46, 440) + extra : 0;
  if (!n || keys) return null;
  if (!wide && height >= rest + list) return <PlayerList view={view} me={me} onName={onName} />;
  // A closest guess has no buzzers, and its form needs the room.
  return view.phase === 'ask' && !view.question?.unit ? <Lamps view={view} me={me} /> : null;
}

/** "You and Bob": whoever holds the phone comes first. */
function together(ids: string[], me: string | null, nameOf: (id: string) => string) {
  return [...ids].sort((a, b) => Number(b === me) - Number(a === me)).map(nameOf).join(' and ');
}

/** What the judge's phone has, and what it can do about the question that is up. */
export interface Judging { brief: Brief | null; onRule: (mark: Mark, part?: Part) => void; onReveal: () => void; onUndo: () => void; onOpen: () => void }
/** How long the ruling buttons stay dead after they appear, so that a thumb on its way somewhere else rules nothing. */
const GUARD_MS = 800;

/**
 * For the player who is judging this question, where their buzzer would be: the answer, and once someone has
 * buzzed, big buttons to say whether they were right. Nothing to type, so that anyone can do it.
 */
function JudgeCard({ view, judging, nameOf, seconds, closed }: { view: View; judging: Judging; nameOf: (id: string | null) => string; seconds: number | null; /** The buzzers wait for the question to be asked. */ closed: boolean }) {
  const [ready, setReady] = useState(false);
  /** Showing everyone the answer ends the question, so it takes two taps. */
  const [sure, setSure] = useState(false);
  useEffect(() => {
    setReady(false);
    setSure(false);
    const t = window.setTimeout(() => setReady(true), GUARD_MS);
    return () => window.clearTimeout(t);
  }, [view.up, view.turn, view.phase]);
  const answer = view.answer ?? (judging.brief?.asked === view.asked ? judging.brief : null);
  const artist = judging.brief?.asked === view.asked ? judging.brief.artist : undefined;
  const q = view.question;
  const rest = view.found === 'song' ? 'artist' : 'song';
  const asks = !view.up ? (q?.own ? 'Your turn to ask' : 'You’re the judge')
    : seconds === 0 ? `Time’s up. Did ${nameOf(view.up)} get it?`
    : q?.both && view.found ? `Did ${nameOf(view.up)} get the ${rest}?`
    : `Did ${nameOf(view.up)} get it?`;
  const button = (look: string, word: string, act: () => void) => (
    <button key={word} className={`btn ${look}`} type="button" aria-disabled={!ready} onClick={() => { if (ready) act(); }}>{word}</button>
  );
  return (
    <div className="judgecard">
      <p className="line" role="status">{asks}{view.up && seconds ? <span className="left">{seconds}</span> : null}{!view.up && <small>{!q?.own ? 'Don’t say it out loud!' : closed ? 'Make up a question and say it out loud. Then open the buzzers.' : 'The buzzers are open.'}</small>}</p>
      {!q?.own && (
        <div className="secret">
          <small>Only you can see this</small>
          {answer ? <p><MathText text={answer.answer} />{artist ? ` by ${artist}` : ''}</p> : <p>Getting the answer…</p>}
          {answer && answer.also.length > 0 && <small>Also right: {answer.also.map(plainMath).join(', ')}</small>}
        </div>
      )}
      {!view.up && view.phase === 'ask' && q?.own && closed && <button className="btn primary" type="button" aria-disabled={!ready} onClick={() => { if (ready) judging.onOpen(); }}>Open the buzzers</button>}
      {view.up && (
        <div className={`verdicts${q?.both && !view.found ? ' four' : ''}`}>
          {q?.both && !view.found
            ? [button('yes', 'Both', () => judging.onRule('right')), button('', 'Song only', () => judging.onRule('half', 'song')), button('', 'Artist only', () => judging.onRule('half', 'artist')), button('no', 'Wrong', () => judging.onRule('wrong'))]
            : [button('yes', 'Right', () => judging.onRule('right')), button('no', 'Wrong', () => judging.onRule('wrong'))]}
        </div>
      )}
      {!view.up && view.phase === 'ask' && (
        <button className="btn quiet" type="button" onClick={() => (sure ? judging.onReveal() : setSure(true))}>{!q?.own ? (sure ? 'Tap again to show everyone' : 'Nobody knows? Show the answer') : sure ? 'Tap again to end it' : closed ? 'Skip this one' : 'Nobody got it? End it'}</button>
      )}
      {view.undo && !view.up && <button className="btn quiet" type="button" onClick={judging.onUndo}>Undo my ruling</button>}
    </div>
  );
}

/**
 * How the question ended, on every phone at once, before the board comes back. Drawn in the color of
 * whoever got it. The host's phone has a button under it to go on sooner.
 */
function Outcome({ view, me, nameOf }: { view: View; me: string | null; nameOf: (id: string) => string }) {
  const got = view.players.filter((p) => earned(view.marks[p.id], 1)).map((p) => p.id);
  const mine = me !== null && got.includes(me);
  const points = earned(view.marks[got[0]], view.question?.level ?? 0);
  const half = view.marks[got[0]] === 'half';
  const names = together(got, me, nameOf);
  const line = !got.length ? 'Nobody got it' : !view.question?.unit ? `${names} got ${half ? (got.length > 1 ? 'half each' : 'half') : 'it'}` : got.length > 1 ? `${names} tied` : `${names} ${mine ? 'were' : 'was'} closest`;
  const only = view.players.find((p) => p.id === got[0]);
  return (
    <div className={`outcome${got.length ? ' won' : ''}`} style={inColor(view, mine ? me : got[0] ?? null)} role="status">
      <span className="badge"><i /><i /><svg viewBox="0 0 48 48" aria-hidden="true"><path d={got.length ? 'M13 25.5l7.5 7.5L35 17' : 'M15 24h18'} /></svg></span>
      <p className="who">{line}{got.length > 0 && '!'}</p>
      {got.length > 0 && <p className="points">+{points}{got.length > 1 && <small> each</small>}</p>}
      {got.length === 1 && only && <p className="total">{mine ? 'You have' : 'Now on'} {only.score}</p>}
      {view.answer?.answer && <p className="a"><MathText text={view.answer.answer} /></p>}
      {view.answer?.note && <p className="hook"><MathText text={view.answer.note} /></p>}
    </div>
  );
}

/**
 * What a player sees and can do, on the host's phone as well as everyone else's. `me` is null for a
 * host who is not playing. Only the player whose turn it is can choose, unless the host has said that they
 * will do it for them (`choosing`). `guess` is for the question that is up.
 */
export default function GamePanel({ view, me, seat, offset, tapped, guess, host, choosing, judging, weak = false, onTap, onGuess, onPick }: {
  view: View; me: string | null; seat: Seat; offset: number; tapped: boolean; guess: Sent | null; host: boolean; choosing: boolean; /** Set when this phone's player is the judge. */ judging?: Judging; /** Nothing has come from the host's phone for a while. */ weak?: boolean; onTap: (at: number) => void; onGuess: (value: number) => void; onPick: (row: string, level: number) => void;
}) {
  const myTurn = me !== null && view.picker === me;
  const mayPick = choosing || myTurn;
  const closing = (view.phase === 'pick' || view.phase === 'judge') && Date.now() + offset < view.boardAt;
  const now = useHostNow(offset, view.phase === 'ask' || closing);
  /** Every screen shows how the question ended, and the board waits. */
  const ending = closing && now < view.boardAt;
  const [lockedUntil, setLockedUntil] = useState(0);
  const handled = useRef(false);
  const nameOf = (id: string | null) => (id === me ? 'You' : view.players.find((p) => p.id === id)?.name ?? '');
  const q = view.question;
  const shown = q !== null && now >= view.showAt;
  const open = now >= view.openAt;
  const won = view.players.filter((p) => view.players.every((o) => o.score <= p.score));
  const got = view.players.filter((p) => earned(view.marks[p.id], 1));
  const mine = got.some((p) => p.id === me);
  /** While the question is open, whoever missed it last. */
  const missed = view.phase === 'ask' ? Object.keys(view.marks).filter((id) => view.marks[id] === 'wrong').at(-1) ?? null : null;
  /** For a tune with one half given: who gave it, and which half is left. */
  const halved = view.phase === 'ask' && view.found ? view.players.find((p) => view.marks[p.id] === 'half' && !view.late.includes(p.id)) : undefined;
  const rest = view.found === 'song' ? 'artist' : 'song';
  const stealLine = view.phase === 'ask' && view.found ? `${halved ? `${nameOf(halved.id)} got the ${view.found}` : `The ${view.found} is taken`}. Who knows the ${rest}?` : '';
  const rows = view.board.filter((r) => r.left.some(Boolean));
  const gotNames = together(got.map((p) => p.id), me, nameOf);
  const seconds = view.dueAt === null ? null : Math.max(0, Math.ceil((view.dueAt - now) / 1000));
  const judge = view.judge ? nameOf(view.judge) : '';

  // On the press itself, not the release. Pressing before the buzzers open costs half a second.
  function press() {
    const at = Date.now();
    if (at + offset < view.openAt) setLockedUntil(at + EARLY_MS);
    else if (at >= lockedUntil) { onTap(at); navigator.vibrate?.(60); }
  }
  const early = now - offset < lockedUntil;

  useEffect(() => { if (ending && mine) navigator.vibrate?.([40, 70, 140]); }, [ending, mine]);

  /** Before the game, a press that only shows the buzzer gets through. */
  const practice = () => {
    const works = view.heard.includes(me!);
    const done = works || tapped;
    return (
      <div className="buzzer">
        <p className="line" role="status">{works ? 'Your buzzer works' : tapped ? (weak ? 'Reconnecting…' : 'Sending it…') : 'Try your buzzer'}<small>{works ? 'You are ready to play.' : done ? '' : 'Press it once before the game starts.'}</small></p>
        <button type="button" className={`push ${done ? 'in' : 'open'}`} aria-label="Buzz" aria-disabled={done}
          onPointerDown={() => { handled.current = true; if (!done) press(); }} onClick={() => { if (!handled.current && !done) press(); handled.current = false; }}>
          <i className="halo" /><i className="rim" /><i className="led" /><i className="well" /><i className="side" /><i className="cap" /><i className="flash" /><span className="say">{works ? 'Works' : tapped ? 'Buzzed' : 'Buzz'}</span>
        </button>
      </div>
    );
  };

  const buzzer = () => {
    if (!me) {
      const says = view.up ? `${nameOf(view.up)} buzzed first${seconds !== null ? (seconds ? `: ${seconds}` : '. Time’s up') : ''}` : q?.own && !view.judge ? (open ? 'The buzzers are open.' : 'Make up a question and say it out loud. Then open the buzzers.') : stealLine;
      return says ? <p className="line" role="status">{says}</p> : null;
    }
    const heard = view.heard.includes(me);
    const out = view.out.includes(me);
    const canPress = !view.up && !view.marks[me] && !out && !tapped && !heard;
    /** What the others still have to say, for a tune. */
    const say = view.found ? `Say the ${rest}!` : 'Say the song and the artist!';
    const [look, word, line, more] =
      view.up === me ? seconds === 0 ? ['in', 'Time’s up', 'Did you get it?', view.judge ? `${judge} decides.` : host ? 'Mark it above to go on.' : 'The game master decides.'] : ['in', seconds ?? 'Go', q?.both ? say : 'You’re first. Say your answer!', q?.both && !view.found ? 'Out loud. Just one is half the points.' : '']
      : view.up ? [view.beaten.includes(me) ? 'out' : 'wait', view.beaten.includes(me) ? 'Too late' : 'Wait', seconds === 0 ? `Time’s up for ${nameOf(view.up)}` : `${nameOf(view.up)} buzzed first`, view.beaten.includes(me) ? 'You buzzed too, just after.' : q?.both ? `They say the ${view.found ? rest : 'song and the artist'}.` : '']
      : view.marks[me] === 'half' ? ['out', 'Got half', `You got the ${view.found ?? 'half'}!`, 'The others can go for the rest.']
      : view.marks[me] ? ['out missed', 'Missed', view.losePoints ? `You missed this one: −${pointsFor(q?.level ?? 0) * (view.late.includes(me) ? 0.5 : 1)}` : 'You missed this one', 'The others can still buzz.']
      : out && q?.own ? ['out', 'Ask', open ? 'The buzzers are open' : 'Make one up and say it out loud', open ? 'This one is yours, so you sit it out.' : 'Then open the buzzers.']
      : out ? ['out', 'Out', 'You looked at the answer', 'You can buzz on the next one.']
      : !canPress ? ['in', 'Buzzed', heard ? 'Checking who was first' : weak ? 'Reconnecting…' : 'Sending it…']
      : early ? ['out', 'Too early', 'Press again when it lights up']
      : q?.own && !open && !missed ? ['wait', 'Wait', judge ? `${judge} is making one up` : 'The game master is making one up', 'It lights up when you can buzz']
      : weak ? ['wait', 'Buzz', 'Reconnecting…', 'You can still press.']
      : stealLine ? [open ? 'open' : 'wait', open ? 'Buzz' : 'Wait', stealLine, open ? 'It’s worth half.' : 'Read this first.']
      : missed ? [open ? 'open' : 'wait', open ? 'Buzz' : 'Wait', `${nameOf(missed)} missed`, 'Press if you know it.']
      : open ? ['open', 'Buzz', q?.both ? 'Press, then say the song and the artist' : 'Press when you know it', q?.both ? 'Know just one? It’s half the points.' : '']
      : ['wait', 'Wait', 'It lights up when you can buzz'];
    // A click with no press before it comes from a keyboard or a screen reader.
    return (
      <div className="buzzer">
        <p className="line" role="status">{line}{view.up && seconds ? <span className="left">{seconds}</span> : null}<small>{more || (view.judge && !(q?.own && !open) ? `${judge} is the judge` : '')}</small></p>
        <button type="button" className={`push ${look}`} aria-label={canPress ? 'Buzz' : String(word)} aria-disabled={!open || !canPress}
          onPointerDown={() => { handled.current = true; if (canPress) press(); }} onClick={() => { if (!handled.current && canPress) press(); handled.current = false; }}>
          <i className="halo" /><i className="rim" /><i className="led" /><i className="well" /><i className="side" /><i className="cap" /><i className="flash" /><span className={`say${typeof word === 'number' ? ' seconds' : ''}`}>{word}</span>
        </button>
      </div>
    );
  };

  return (
    <section className={`game in-${view.phase}${ending ? ' ending' : ''}${(view.phase === 'ask' && me && view.up === me) || (ending && mine) ? ' mine' : ''}`} style={inColor(view, me)} aria-live="polite">
      <i className="spill" />
      {view.phase === 'lobby' && <p className="question">{me ? `You are in, ${view.players.find((p) => p.id === me)?.name}. The game starts soon.` : 'Waiting for everyone to join.'}</p>}
      {view.phase === 'lobby' && me && !host && practice()}

      {ending && <Outcome key={view.boardAt} view={view} me={me} nameOf={nameOf} />}
      {!ending && q && (view.phase === 'ask' || view.phase === 'judge') && (
        <div key={view.asked} className="ask">
          <div className="chiprow"><span className="chip">{q.row}</span><span className="chip plain">{pointsFor(q.level)}</span><span className="count">{view.asked} / {view.total}</span></div>
          {!shown && <div className="tile"><i className="front">{pointsFor(q.level)}</i><p className="question">{q.picture ? 'Get ready: a picture' : q.both ? 'Listen for the song and the artist' : q.sound || q.tune ? 'Get ready to listen' : q.unit ? 'Get ready to guess a number' : 'Get ready'}</p></div>}
          {/* Loaded while everyone waits, so it is there when the question opens. */}
          {q.picture && <div className="pic" hidden={!shown}><Picture key={view.asked} seat={seat} picture={q.picture} alt={q.pictureAlt} /></div>}
          {shown && <p className={`question${q.text.length > 90 ? ' long' : ''}`}><QuestionWords text={q.text} /></p>}
        </div>
      )}
      {view.phase === 'ask' && (judging ? <JudgeCard view={view} judging={judging} nameOf={nameOf} seconds={seconds} closed={!open} /> : !q?.unit ? buzzer() : me && view.out.includes(me) ? <p className="line" role="status">You looked at the answer, so you sit this one out.</p> : me && open && <GuessEntry key={view.turn} unit={q.unit} points={pointsFor(q.level)} sent={guess} onGuess={onGuess} />)}
      {view.phase === 'judge' && judging && !q?.unit && <JudgeCard view={view} judging={judging} nameOf={nameOf} seconds={null} closed={false} />}
      {!ending && view.answer && view.phase !== 'over' && (
        <div className="answer">
          {view.phase === 'pick' && Object.keys(view.marks).length > 0 && <p className="result" role="status">{!got.length ? 'Nobody got it' : q?.unit ? `Closest: ${gotNames}, ${pointsFor(q.level)} points${got.length > 1 ? ' each' : ''}` : `${gotNames} got ${view.marks[got[0].id] === 'half' ? 'half' : 'it'}: ${earned(view.marks[got[0].id], q?.level ?? 0)} points${got.length > 1 ? ' each' : ''}`}</p>}
          {view.answer.answer && <p className="a"><MathText text={view.answer.answer} /></p>}
          {view.answer.also.length > 0 && <p className="hook">Also right: {view.answer.also.map(plainMath).join(', ')}</p>}
          {view.answer.note && <p className="hook"><MathText text={view.answer.note} /></p>}
          {view.answer.credit && <p className="credit">{view.answer.credit}</p>}
          {view.phase === 'judge' && <Guesses view={view} nameOf={nameOf} />}
        </div>
      )}

      {view.phase === 'pick' && judging && view.undo && <button className="btn quiet judge-undo" type="button" onClick={judging.onUndo}>Undo my ruling</button>}

      {!ending && view.phase === 'pick' && view.asked < view.total && (
        <>
          <p className="verdict">{!view.picker ? 'Waiting for someone to join' : myTurn ? 'Your turn to choose' : choosing ? `Choose for ${nameOf(view.picker)}` : `${nameOf(view.picker)} chooses`}</p>
          {/* The others see the board too, but only the one who chooses can press. */}
          <div className={`pickrows${mayPick ? '' : ' watch'}`} style={{ '--n': rows.length } as CSSProperties}>
            {rows.map((r) => (
              <div key={r.row} className="pickrow">
                <span>{r.row}</span>
                {r.left.map((n, i) => <button key={i} type="button" className="btn" disabled={!n || !mayPick} data-left={n} aria-label={`${r.row} for ${pointsFor(i + 1)}`} onClick={() => onPick(r.row, i + 1)}>{pointsFor(i + 1)}</button>)}
              </div>
            ))}
          </div>
        </>
      )}
      {!ending && view.phase === 'pick' && view.asked === view.total && <p className="verdict">That was the last question</p>}
      {view.phase === 'over' && won.length === 1 && <Burst />}
      {view.phase === 'over' && <p className="question">{won.length === 1 ? `${nameOf(won[0].id)} ${won[0].id === me ? 'win' : 'wins'}!` : won.length ? 'It’s a tie!' : 'The game is over.'}</p>}
    </section>
  );
}
