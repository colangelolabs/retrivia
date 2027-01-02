import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { adjust, correct, drop, finish, GAME_NAME, guess, hush, join, keepHistory, mayJudge, newGame, openNow, pick, playOn, playSound, remove, reveal, rule, sitOut, skip, split, start, takeOver, tap, toBoard, undo, type Clip, type Entry, type Game, type Mark, type Part, type Question, type View } from '../lib/game';
import { hostRoom, type HostRoom, type HostState } from '../lib/gameRoom';
import { games, type Seat } from '../lib/gameServer';
import type { GameSettings } from '../lib/gameSetup';
import { soundPlayer } from '../lib/gameSound';
import { hear, hearTune, type Heard } from '../lib/heard';
import { copyText, oneTap, stay } from '../lib/phone';
import { playerAddress } from '../lib/tunes';
import { Bar, FrontBar, HomeCheck } from './GameFrame';
import GameLog from './GameLog';
import GamePanel, { inColor, MyScore, PlayerList, Scores, useScreenOn } from './GamePanel';
import GameSetup from './GameSetup';
import { MathText } from '../components/MathText';
import { plainMath } from '../lib/math';

const HOST_KEY = 'retrivia.game.hosting';
const USED_KEY = 'retrivia.game.used';
/** The history of the last game, for a look back once it has ended. */
const HISTORY_KEY = 'retrivia.game.history';
/** The game lives here, answers included, so a reload carries on where it was. `at` is when it last changed. */
interface Saved { seat: Seat; playing: boolean; game: Game; at: number; locked?: boolean }
/** A game left open for longer than this is over, so that a new evening does not start in the last one. */
export const OLD_MS = 6 * 60 * 60 * 1000;
export const lastGame = () => { const s = load<Saved | null>(HOST_KEY, null); return s && Date.now() - s.at < OLD_MS ? s : null; };
function load<T>(key: string, fallback: T): T { try { return JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback; } catch { return fallback; } }
function keep(key: string, value: unknown) { try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(value)); } catch { /* only a reload is affected */ } }

/** Starting and running a game. The host may play too, so the answer stays hidden here until everyone sees it. */
export default function GameHost({ report }: { report: (e: unknown) => void }) {
  const [saved, setSaved] = useState<Saved | null>(lastGame);
  const [used, setUsed] = useState<string[]>(() => load<string[]>(USED_KEY, []));
  const usedSet = useMemo(() => new Set(used), [used]);
  const [past, setPast] = useState(() => load<Entry[]>(HISTORY_KEY, []));
  const [looking, setLooking] = useState(false);
  /** Puts the history of the game on this phone aside, before it is ended or another takes its place. */
  const shelve = useCallback(() => {
    const log = load<Saved | null>(HOST_KEY, null)?.game.log;
    if (log?.length) { keep(HISTORY_KEY, log); setPast(log); }
  }, []);

  const open = useCallback(async (code: string, settings: GameSettings, questions: Question[]) => {
    const seat = await games.start(code);
    const at = Date.now();
    // Turns start at the time, so that a phone left open from an earlier game with this code never takes a new question for one it pressed for.
    const game = newGame(GAME_NAME, questions, rulesOf(settings), [], at);
    const playing = settings.hostName.trim() !== '';
    const next = { seat, playing, game: playing ? join(game, seat.player, settings.hostName) : game, at };
    shelve();
    keep(HOST_KEY, next);
    setSaved(next);
  }, [shelve]);
  const asked = useCallback((id: string) => setUsed((u) => { if (u.includes(id)) return u; const next = [...u, id].slice(-2000); keep(USED_KEY, next); return next; }), []);
  const end = useCallback(() => { shelve(); keep(HOST_KEY, null); setSaved(null); games.end().catch(report); }, [report, shelve]);

  if (!saved && looking) {
    return (
      <>
        <FrontBar />
        <main className="screen">
          <h2>Last game</h2>
          <div className="fill"><GameLog log={past} /></div>
          <div className="dock"><button className="btn primary" type="button" onClick={() => setLooking(false)}>Back</button></div>
        </main>
      </>
    );
  }
  if (!saved) return <GameSetup again={false} used={usedSet} onReady={open} report={report} onHistory={past.length ? () => setLooking(true) : undefined} />;
  return <Running key={saved.seat.seat} first={saved} used={usedSet} onAsked={asked} onEnd={end} report={report} />;
}

const HEARD: Record<Exclude<Heard, 'right'>, string> = { close: 'That is close. Tap Right or Wrong to go on.', wrong: 'No match. Tap Wrong to go on, or Right to count it anyway.' };
/** What the host is told about a typed answer. `mark` is the button to go on with, and `part` which half of a tune it was. */
interface Advice { mark: Mark | null; close: boolean; says: string; part?: Part }
/** `left` is the half of a tune that is still to be had, once the other has been given. */
function advise(said: string, q: Question, left: Part | null): Advice {
  if (left) {
    const heard = hearTune(said, q.answer, q.artist!)[left];
    return { mark: heard === 'close' ? null : heard, close: heard === 'close', says: heard === 'right' ? '' : HEARD[heard] };
  }
  if (!q.artist) {
    const heard = hear(said, q);
    return { mark: heard === 'close' ? null : heard, close: heard === 'close', says: heard === 'right' ? '' : HEARD[heard] };
  }
  const { song, artist } = hearTune(said, q.answer, q.artist);
  if (song === 'right' && artist === 'right') return { mark: 'right', close: false, says: '' };
  if (song === 'right' || artist === 'right') {
    const [got, other, how] = song === 'right' ? ['song', 'artist', artist] : ['artist', 'song', song];
    return { mark: 'half', part: got as Part, close: true, says: `That is the ${got}. ${how === 'close' ? `The ${other} is close.` : `No match for the ${other}.`}` };
  }
  const close = song === 'close' || artist === 'close';
  return { mark: close ? null : 'wrong', close, says: close ? 'That is close. You decide.' : 'No match for the song or the artist.' };
}
/** The marks a host can give, with the words on their buttons. */
const marksFor = (q: Question | null): [Mark, string][] => (q?.artist ? [['right', 'Both'], ['half', 'Just one'], ['wrong', 'Wrong']] : [['right', 'Right'], ['wrong', 'Wrong']]);
/** The same for putting one player's result right. With the halves of a tune shared out, nobody can be given both. */
function fixesFor(q: Question | null, view: View, id: string): [Mark, string][] {
  const shared = view.late.includes(id) || view.players.some((p) => p.id !== id && view.marks[p.id] === 'half');
  return q?.artist && shared ? [['half', view.late.includes(id) ? 'Right' : 'Just one'], ['wrong', 'Wrong']] : marksFor(q);
}
/** How long the buttons for a ruling stay dead after they appear, so that a thumb on its way to the buzzer rules nothing. */
const GUARD_MS = 800;
function useGuard(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => { const t = window.setTimeout(() => setReady(true), GUARD_MS); return () => window.clearTimeout(t); }, []);
  return ready;
}

/**
 * For the host while a player is up: marks them, with or without checking what they said first. A right answer
 * counts at once, and the mark can be taken back. The host may be playing, so any other check never shows
 * the answer, and what is typed stays on this phone. It stands at the top of the screen, well away from the
 * buzzer, and the keyboard comes only when a box is tapped.
 */
function Verdict({ question, found, name, secret, once, onMark, onSplit, onReveal }: { question: Question; found: Part | null; name: string | null; /** The answer, when this phone is peeking. */ secret: ReactNode; once: (act: () => void) => void; onMark: (mark: Mark) => void; onSplit: (part: Part) => void; onReveal: () => void }) {
  const [said, setSaid] = useState('');
  /** For a tune, which has a box each for the song and the artist. Either order counts. */
  const [by, setBy] = useState('');
  const [heard, setHeard] = useState<Advice | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const second = useRef<HTMLInputElement>(null);
  const ready = useGuard();
  const both = !!question.artist && !found;
  /** The half of a tune that is still to be had. */
  const left: Part | null = question.artist && found ? (found === 'song' ? 'artist' : 'song') : null;
  const all = `${said} ${by}`.trim();
  function check(e: FormEvent) {
    e.preventDefault();
    if (!all) return;
    once(() => {
      const result = advise(all, question, left);
      if (result.mark === 'right') { onMark('right'); return; }
      setHeard(result);
      // Puts the keyboard away, so the buttons are in sight.
      field.current?.blur();
      second.current?.blur();
    });
  }
  function type(box: HTMLInputElement, set: (text: string) => void) {
    set(box.value);
    // A phone's keyboard may still correct the last word as it closes, which is not new typing.
    if (document.activeElement === box) setHeard(null);
  }
  const box = { type: 'text', className: 'grow', autoComplete: 'off', autoCapitalize: 'none', spellCheck: false, maxLength: 80 } as const;
  const who = name ? `${name} said` : 'you said';
  const button = (key: string, word: string, picked: boolean, act: () => void, quiet = false) => (
    <button key={key} className={`btn${quiet ? ' quiet' : ''}${picked ? ' primary' : ''}`} type="button" aria-disabled={!ready} {...stay} onClick={() => { if (ready) once(act); }}>{word}</button>
  );
  const picked = (mark: Mark, part?: Part) => !!heard && (heard.mark ?? mark) === mark && (!part || heard.part === part);
  return (
    <>
      <h2>{name ? `${name} buzzed first` : 'You buzzed first'}{left ? `: the ${left}` : ''}</h2>
      {secret}
      {!question.own && <form className="row" onSubmit={check}>
        <input {...box} ref={field} aria-label={both ? `The song ${who}` : `What ${who}`} placeholder={both ? 'Song' : left === 'artist' ? 'Artist' : left === 'song' ? 'Song' : name ? `What did ${name} say?` : 'What did you say?'} enterKeyHint={both ? 'next' : 'go'} value={said} onChange={(e) => type(e.target, setSaid)} onKeyDown={(e) => { if (both && !by && e.key === 'Enter') { e.preventDefault(); second.current?.focus(); } }} />
        {both && <input {...box} ref={second} aria-label={`The artist ${who}`} placeholder="Artist" enterKeyHint="go" value={by} onChange={(e) => type(e.target, setBy)} />}
        <button className="btn" type="submit" disabled={!all} {...stay}>Check</button>
      </form>}
      {heard && <p className={`heard ${heard.close ? 'close' : 'wrong'}`} role="status">{heard.says}</p>}
      <div className={`row${question.artist ? ' tight' : ''}`}>
        {both ? [
          button('right', 'Both', picked('right'), () => onMark('right')),
          button('song', 'Song only', picked('half', 'song'), () => onSplit('song')),
          button('artist', 'Artist only', picked('half', 'artist'), () => onSplit('artist')),
          button('wrong', 'Wrong', picked('wrong'), () => onMark('wrong')),
        ] : [button('right', 'Right', picked('right'), () => onMark('right')), button('wrong', 'Wrong', picked('wrong'), () => onMark('wrong'))]}
      </div>
      {!question.own && <div className="row">{button('reveal', 'Show answer to everyone', false, onReveal, true)}</div>}
    </>
  );
}

/** Marking whoever is up once the answer is out. */
function Judge({ view, question, me, name, onMark }: { view: View; question: Question | null; me: string | null; name: string; onMark: (mark: Mark) => void }) {
  const ready = useGuard();
  const marks: [Mark, string][] = question?.artist && view.found ? [['right', 'Right'], ['wrong', 'Wrong']] : marksFor(question);
  return (
    <>
      <h2>{view.up === me ? 'Were you right? Ask the room.' : view.question?.both ? `What did ${name} get?` : `Was ${name} right?`}</h2>
      <div className="row">
        {marks.map(([mark, word]) => <button key={mark} className={`btn${mark === 'right' ? ' primary' : ''}`} type="button" aria-disabled={!ready} onClick={() => { if (ready) onMark(mark); }}>{word}</button>)}
      </div>
    </>
  );
}

function closest(view: View): string {
  const names = view.players.filter((p) => view.marks[p.id] === 'right').map((p) => p.name);
  return names.length > 1 ? `${names.join(' and ')} tied` : names.length ? `${names[0]} was closest` : 'Nobody gets the points';
}

/**
 * Where a song plays: YouTube's own player, untouched and with nothing over it, as YouTube's rules ask. It shows
 * the title, so it is kept away from the buzzer, for a host who plays along without looking.
 */
function Tune({ clip, playing }: { clip: Clip; playing: number }) {
  const src = playerAddress(clip);
  return (
    <section className="tune" aria-label="Song">
      {!src ? <p className="msg err">This song has no video to play. Skip it.</p>
        : playing ? <iframe key={playing} title="YouTube player" src={src} allow="autoplay; encrypted-media" />
        : <p>The song plays up here, with its title. No peeking!</p>}
    </section>
  );
}

/** For sending the way in to the players. The address opens the form to join with the code filled in. */
function Copies({ code }: { code: string }) {
  const [last, setLast] = useState<{ what: 'link' | 'code'; worked: boolean } | null>(null);
  const url = `${window.location.origin}/#join-${code}`;
  useEffect(() => {
    if (!last) return;
    const t = window.setTimeout(() => setLast(null), 2000);
    return () => window.clearTimeout(t);
  }, [last]);
  const button = (what: 'link' | 'code', text: string) => (
    <button className="barbtn" type="button" onClick={() => void copyText(text).then((worked) => setLast({ what, worked }))}>{last?.what === what ? (last.worked ? 'Copied' : 'Not copied') : `Copy ${what}`}</button>
  );
  return (
    <div className="copies" aria-live="polite">
      {button('link', url)}
      {button('code', code)}
      {'share' in navigator && <button className="barbtn" type="button" onClick={() => { navigator.share({ title: GAME_NAME, url }).catch(() => { /* closed without sharing */ }); }}>Share</button>}
    </div>
  );
}

/** Points a game master can add or take by hand. Half of a Name That Tune question is 50, and a fair share may be less. */
const STEPS = [10, 50, 100];

const rulesOf = (s: GameSettings) => ({ losePoints: s.losePoints, answerMs: s.answerSeconds * 1000, judging: s.judging });

function Running({ first, used, onAsked, onEnd, report }: { first: Saved; used: ReadonlySet<string>; onAsked: (id: string) => void; onEnd: () => void; report: (e: unknown) => void }) {
  const [state, setState] = useState<HostState | null>(null);
  const [setup, setSetup] = useState(false);
  const [menu, setMenu] = useState<'menu' | 'players' | 'history' | 'home' | null>(null);
  /** The player whose result or place is being changed on the menu. */
  const [chosen, setChosen] = useState<string | null>(null);
  /** The turn after which the host has taken over the choice, and from whom. */
  const [choosingFor, setChoosingFor] = useState<{ turn: number; id: string } | null>(null);
  const [locked, setLocked] = useState(!!first.locked);
  const shut = useRef(locked);
  /** How many changes the server has not answered yet. Leaving waits for them, or the game would come back without them. */
  const asking = useRef(0);
  const [ending, setEnding] = useState(false);
  const [playing, setPlaying] = useState(first.playing);
  const [name, setName] = useState('');
  const plays = useRef(first.playing);
  const room = useRef<HostRoom | null>(null);
  const seat = useRef(first.seat);
  const [player] = useState(soundPlayer);
  const [once] = useState(() => oneTap());
  /** The question whose answer this phone is looking at, or asking about looking at. */
  const [peek, setPeek] = useState<{ id: string; sure: boolean } | null>(null);
  /** The turn whose song has been played, and how often. */
  const [song, setSong] = useState({ turn: 0, times: 0 });
  const me = playing ? first.seat.player : null;
  useScreenOn();

  useEffect(() => {
    const r = hostRoom(games.open, seat.current.channel, load<Saved>(HOST_KEY, first).game, first.seat.player, (s) => {
      setState(s);
      keep(HOST_KEY, { seat: seat.current, playing: plays.current, game: s.game, at: Date.now(), locked: shut.current });
    });
    room.current = r;
    let hiddenAt = 0;
    const seen = () => { if (document.visibilityState !== 'visible') hiddenAt = Date.now(); else if (Date.now() - hiddenAt > 3000) r.wake(); };
    document.addEventListener('visibilitychange', seen);
    window.addEventListener('online', r.wake);
    return () => { document.removeEventListener('visibilitychange', seen); window.removeEventListener('online', r.wake); r.close(); player.stop(); };
  }, [first, player]);

  const view = state?.view;
  const questionId = state?.game.question?.own ? undefined : state?.game.question?.id;
  // The menu is never in the way of a question or a buzz.
  useEffect(() => { setMenu(null); setEnding(false); }, [view?.phase, view?.up, view?.turn]);
  // Draws the board's own button once the screens are done showing how the question ended.
  const [, redraw] = useState(0);
  useEffect(() => { const t = window.setTimeout(() => redraw((n) => n + 1), Math.max(0, (view?.boardAt ?? 0) - Date.now()) + 20); return () => window.clearTimeout(t); }, [view?.boardAt]);
  // The same for the wait before the buzzers open.
  useEffect(() => { const t = window.setTimeout(() => redraw((n) => n + 1), Math.max(0, (view?.openAt ?? 0) - Date.now()) + 20); return () => window.clearTimeout(t); }, [view?.openAt]);
  useEffect(() => { if (questionId) onAsked(questionId); }, [questionId, onAsked]);

  // With no TV in the game, the sound plays here.
  const sound = view?.phase === 'ask' && !view.up ? view.question?.sound : null;
  const here = state?.tvs === 0;
  useEffect(() => {
    if (!sound || !here || !view) { player.stop(); return; }
    const t = window.setTimeout(() => player.play(sound, () => games.media(seat.current, sound)).catch(report), Math.max(0, view.showAt - Date.now()));
    return () => window.clearTimeout(t);
  }, [sound, here, view?.asked, view?.plays, player, report]);

  if (!state || !view) return null;
  const act = (change: (g: Game, now: number) => Game) => { room.current?.act(change); player.unlock(); };
  /** For a button. What the rules do by themselves, a buzz and a guess go through act. */
  const press = (change: (g: Game, now: number) => Game) => once(() => act(change));
  const nameOf = (id: string | null) => view.players.find((p) => p.id === id)?.name ?? '';

  const goHome = () => once(() => { if (!asking.current) setMenu('home'); });
  function playToo(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    plays.current = true; setPlaying(true);
    act((g, now) => {
      const joined = join(g, first.seat.player, name);
      // Someone who has just made up the question that is up sits it out.
      return joined.question?.own && !joined.judge ? sitOut(joined, first.seat.player, now) : joined;
    });
  }
  /** The game master's own player has no seat to take away, and goes by leaving the game. */
  function stopPlaying(id: string) {
    plays.current = false; setPlaying(false);
    act((g, now) => remove(g, id, now));
  }
  async function removePlayer(id: string) {
    asking.current++;
    try {
      const channel = await games.remove(id);
      seat.current = { ...seat.current, channel };
      room.current?.moveWithout(id, channel);
    } catch (e) { report(e); } finally { asking.current--; }
  }
  /** Kept with the game, so that the menu still shows it after a reload or a look at the home screen. */
  async function lock(on: boolean) {
    asking.current++;
    try {
      await games.lock(on);
      shut.current = on; setLocked(on);
      const now = load<Saved | null>(HOST_KEY, null);
      if (now) keep(HOST_KEY, { ...now, locked: on });
    } catch (e) { report(e); } finally { asking.current--; }
  }

  if (menu === 'home') {
    return (
      <>
        <Bar onHome={goHome} />
        <HomeCheck onStay={() => setMenu(null)}><p>The game waits until you are back. Nobody loses their place or their points, and <b>Back to your game</b> on the home screen brings you back in.</p></HomeCheck>
      </>
    );
  }

  if (setup) {
    return <GameSetup again editing={view.phase === 'lobby'} used={used} report={report} onHome={goHome} onBack={() => setSetup(false)} onReady={async (_, settings, questions) => { act((g) => { const next = keepHistory(g, hush(newGame(GAME_NAME, questions, { ...rulesOf(settings), noJudge: g.noJudge }, g.players, g.turn + 1), g.quiet)); return g.phase === 'lobby' ? { ...next, players: g.players } : next; }); setChoosingFor(null); setPeek(null); setSetup(false); }} />;
  }

  const guessing = !!view.question?.unit;
  const toGuess = guessing && view.phase === 'ask' ? view.players.filter((p) => view.buzzers[p.id] === 'ready') : [];
  // After a closest guess anyone can be given the points, such as a player whose phone gave out.
  const markable = (id: string) => (view.phase === 'pick' || (view.phase === 'judge' && guessing)) && (guessing || !!view.marks[id]);
  const done = view.phase === 'pick' && view.asked === view.total;
  const question = state.game.question;
  /** Another player is the judge of this question, so this phone leaves the ruling to them. */
  const theirs = view.judge !== null && view.judge !== me ? view.judge : null;
  /** This phone's own player is the judge, and rules where everyone who judges does: in place of the buzzer. */
  const mine = me !== null && view.judge === me;
  const away = view.players.filter((p) => p.id !== me && view.buzzers[p.id] === 'away');
  const awayIds = view.players.filter((p) => view.buzzers[p.id] === 'away').map((p) => p.id);
  /** The host's player, if they have not had their go at the question that is up, and so would sit it out to see the answer. */
  const mayBuzz = !!me && view.up !== me && !view.marks[me] && !view.out.includes(me) && !state.game.guesses[me];
  /** Not while the host is answering or has a guess in, since the answer would still count for them. */
  const canPeek = view.phase === 'ask' && !!question && !question.own && !(me && (view.up === me || state.game.guesses[me]));
  const peeking = canPeek && peek?.id === question.id ? peek : null;
  const secret = peeking?.sure && question ? (
    <div className="secret">
      <small>Only on this phone</small>
      <p>{question.closest ? question.closest.number.toLocaleString('en-US') : <MathText text={question.answer} />}{question.artist ? ` by ${question.artist}` : ''}</p>
      {question.also.length > 0 && <small>Also right: {question.also.map(plainMath).join(', ')}</small>}
    </div>
  ) : null;
  function look() {
    if (peeking) setPeek(null);
    else setPeek({ id: question!.id, sure: !mayBuzz });
  }
  function lookNow() {
    setPeek({ id: question!.id, sure: true });
    if (me) act((g, now) => sitOut(g, me, now));
  }
  const showPlayers = (id: string) => once(() => { setChosen(id); setMenu('players'); });
  /** Someone to take back the last ruling from. */
  const ruled = state.game.ruled && !view.up && (view.phase === 'ask' || view.phase === 'pick') ? state.game.ruled : null;
  const undoButton = ruled && !mine && <button className="btn quiet" type="button" onClick={() => press(undo)}>Undo ruling</button>;
  /** Says who is judging, with a way to rule here instead if their phone has gone. */
  const takeOverRow = theirs && (
    <>
      <h2>{awayIds.includes(theirs) ? `${nameOf(theirs)}, the judge, is offline` : `${nameOf(theirs)} is judging`}</h2>
      <div className="row"><button className="btn quiet" type="button" onClick={() => press((g, now) => (g.question?.own && me ? sitOut(takeOver(g), me, now) : takeOver(g)))}>Rule it myself</button></div>
    </>
  );
  /** While every screen shows how the question ended. */
  const showing = (view.phase === 'pick' || view.phase === 'judge') && Date.now() < view.boardAt;
  /** Whose turn to choose it is, when that is someone else's and the board is up. */
  const other = view.phase === 'pick' && !done && view.picker !== me && !showing ? view.picker : null;
  const choosing = other !== null && choosingFor?.turn === view.turn && choosingFor.id === other;
  // Taken away as soon as someone is up, which stops the music.
  const clip = view.phase === 'ask' && !view.up ? state.game.question?.clip : undefined;
  const heardSong = song.turn === view.turn ? song.times : 0;
  const { host } = window.location;

  if (menu === 'history') {
    return (
      <>
        <Bar onHome={goHome} />
        <main className="screen">
          <h2>History</h2>
          <div className="fill"><GameLog log={state.game.log ?? []} nameOf={(id, then) => nameOf(id) || then} /></div>
          <div className="dock"><button className="btn primary" type="button" onClick={() => once(() => setMenu(view.phase === 'over' ? null : 'menu'))}>{view.phase === 'over' ? 'Back to the scores' : 'Back to the menu'}</button></div>
        </main>
      </>
    );
  }

  if (menu === 'players') {
    const who = view.players.find((p) => p.id === chosen);
    const right = !!who && view.marks[who.id] === 'right';
    return (
      <>
        <Bar onHome={goHome} />
        <main className="screen">
          <h2>Players</h2>
          {!who && <p>Tap a player to fix their points or to remove them.</p>}
          <div className="fill">
            <div className="people">
              {[...view.players].sort((a, b) => b.score - a.score).map((p) => (
                <button key={p.id} type="button" aria-pressed={p.id === chosen} onClick={() => setChosen(p.id === chosen ? null : p.id)}>
                  <i className="dot" style={inColor(view, p.id)} /><span className="name">{p.id === me ? 'You' : p.name}{p.id !== me && view.buzzers[p.id] === 'away' && <small> offline</small>}{view.judging && state.game.noJudge.includes(p.id) && <small> no judging</small>}</span><span className="n">{p.score}</span>
                </button>
              ))}
            </div>
          </div>
          {who && (
            <div className="dock fixes">
              {markable(who.id) && !guessing && fixesFor(question, view, who.id).filter(([mark]) => mark !== view.marks[who.id]).map(([mark, word]) => <button key={mark} className="btn" type="button" onClick={() => press((g, now) => correct(g, who.id, mark, now))}>{view.question?.both ? `Mark: ${word}` : mark === 'right' ? 'Mark it right' : 'Mark it wrong'}</button>)}
              {markable(who.id) && guessing && <button className="btn" type="button" onClick={() => press((g, now) => correct(g, who.id, right ? 'wrong' : 'right', now))}>{right ? 'Take the points' : 'Give the points'}</button>}
              <div className="steps" role="group" aria-label={`Change ${who.name}'s points`}>
                {[-1, 1].flatMap((sign) => STEPS.map((n) => <button key={sign * n} className="btn quiet" type="button" aria-label={sign < 0 ? `Take ${n} points from ${who.name}` : `Give ${who.name} ${n} points`} onClick={() => press((g) => adjust(g, who.id, sign * n))}>{sign < 0 ? '−' : '+'}{n}</button>))}
              </div>
              {view.judging && <button className="btn quiet judging" type="button" onClick={() => press((g) => mayJudge(g, who.id, g.noJudge.includes(who.id)))}>{state.game.noJudge.includes(who.id) ? 'Let them judge' : 'Never ask to judge'}</button>}
              {who.id === me
                ? <button className="btn danger" type="button" onClick={() => once(() => { setChosen(null); stopPlaying(who.id); })}>Stop playing</button>
                : <button className="btn danger" type="button" onClick={() => once(() => { setChosen(null); void removePlayer(who.id); })}>Remove {who.name}</button>}
            </div>
          )}
          <div className="dock"><button className="btn primary" type="button" onClick={() => once(() => setMenu('menu'))}>Back to the menu</button></div>
        </main>
      </>
    );
  }

  if (menu) {
    return (
      <>
        <Bar onHome={goHome} />
        <main className="screen">
          <h2>Game menu</h2>
          <p>Code <b>{seat.current.code}</b>. {state.tvs ? 'The TV is connected.' : 'No TV is connected.'}</p>
          <Copies code={seat.current.code} />
          <div className="fill">
            <button type="button" className="choice" onClick={() => { setChosen(null); setMenu('players'); }}><span><b>Players</b><small>{view.players.length} in the game: fix points or remove</small></span></button>
            <button type="button" className="choice" onClick={() => setMenu('history')}><span><b>History</b><small>Who got what, and points changed by hand</small></span></button>
            {!me && view.phase !== 'over' && (
              <form className="row" onSubmit={playToo}>
                <label className="grow" htmlFor="host-name">To play too, type your name<input type="text" id="host-name" autoComplete="nickname" maxLength={16} value={name} onChange={(e) => setName(e.target.value)} /></label>
                <button className="btn" type="submit" disabled={!name.trim()}>Play too</button>
              </form>
            )}
            <label className="check"><input type="checkbox" checked={locked} onChange={(e) => void lock(e.target.checked)} />Lock the game to new players</label>
            <label className="check"><input type="checkbox" checked={!view.quiet} onChange={(e) => act((g) => hush(g, !e.target.checked))} />Sounds on the TV</label>
            <div className="row">
              {view.phase === 'pick' && !done && !ending && <button className="btn quiet" type="button" onClick={() => press(finish)}>Final scores now</button>}
              {ending
                ? <><button className="btn danger" type="button" onClick={() => once(() => { room.current?.end(); onEnd(); })}>End for everyone</button><button className="btn quiet" type="button" onClick={() => once(() => setEnding(false))}>Keep playing</button></>
                : <button className="btn quiet" type="button" onClick={() => once(() => setEnding(true))}>End the game</button>}
            </div>
          </div>
          <div className="dock"><button className="btn primary" type="button" onClick={() => once(() => setMenu(null))}>Back to the game</button></div>
        </main>
      </>
    );
  }

  return (
    <>
      <Bar onHome={goHome}>
        <MyScore view={view} me={me} />
        {/* Up here, so that it is never taken for the button that shows the answer to everyone. */}
        {canPeek && !mine && <button className="barbtn" type="button" aria-pressed={!!peeking} onClick={() => once(look)}>{peeking ? 'Hide' : 'Peek'}</button>}
        <button className="barbtn" type="button" onClick={() => once(() => setMenu('menu'))}>Menu</button>
      </Bar>
      <main className="screen hosting">
        {!state.up && <p className="notice warn" role="status">Connecting…</p>}
        {view.phase === 'lobby' ? (
          <>
            <section className="invite">
              <p>On your phone, go to <b>{host}</b> and tap <b>Join a game</b>. The code is</p>
              <p className="gamecode">{seat.current.code}</p>
              <Copies code={seat.current.code} />
              <p>{state.tvs ? 'The TV is connected.' : `On the TV or a laptop, go to ${host}/tv and type the code.`}</p>
            </section>
            {view.judging && <p>Players take turns as judge. Tap a name to leave someone out.</p>}
            <div className="fill">{view.players.length ? <PlayerList view={view} me={me} onName={showPlayers} /> : <p>Nobody has joined yet.</p>}</div>
          </>
        ) : (
          <>
            {peeking && !peeking.sure ? (
              <section className="gmbar peek" aria-label="Only on this phone">
                <h2>See the answer and sit this one out?</h2>
                <div className="row"><button className="btn" type="button" onClick={() => once(lookNow)}>Show only me</button><button className="btn quiet" type="button" onClick={() => once(() => setPeek(null))}>Not now</button></div>
              </section>
            ) : !guessing && !view.judge && view.up && (view.phase === 'ask' || view.phase === 'judge') && question ? (
              <section className="gmbar ruling" aria-label="Game master">
                {view.phase === 'ask'
                  ? <Verdict key={view.turn} question={question} found={view.found} name={view.up === me ? null : nameOf(view.up)} secret={secret} once={once} onMark={(mark) => act((g, now) => rule(g, mark, now, awayIds))} onSplit={(part) => act((g, now) => split(g, part, now, awayIds))} onReveal={() => act(reveal)} />
                  : <Judge key={view.turn} view={view} question={question} me={me} name={nameOf(view.up)} onMark={(mark) => press((g, now) => rule(g, mark, now))} />}
              </section>
            ) : secret && <section className="gmbar peek" aria-label="Only on this phone">{secret}</section>}
            {clip && <Tune clip={clip} playing={heardSong} />}
            <GamePanel view={view} me={me} seat={seat.current} offset={0} tapped={false} guess={me && state.game.guesses[me] ? { value: state.game.guesses[me].value, arrived: true } : null} host choosing={choosing}
              judging={mine && question ? {
                brief: { asked: view.asked, answer: question.answer, also: question.also, artist: question.artist },
                onRule: (mark, part) => act((g, now) => (part && g.phase === 'ask' ? split(g, part, now, awayIds) : rule(g, mark, now, awayIds))),
                onReveal: () => act(reveal),
                onUndo: () => act(undo),
                onOpen: () => act(openNow),
              } : undefined} onTap={(at) => me && act((g, now) => tap(g, me, g.turn, at, now))} onGuess={(value) => me && act((g, now) => guess(g, me, g.turn, value, now, now))} onPick={(row, level) => press((g, now) => pick(g, choosing ? g.picker : me, row, level, now, awayIds, first.seat.player))} />
            <Scores view={view} me={me} extra={view.phase === 'ask' ? (clip ? 320 : mine ? 180 : view.up || peeking ? 240 : 90) : other || ruled ? 86 : 1} onName={view.phase === 'pick' ? showPlayers : undefined} />
          </>
        )}

        {view.phase === 'lobby' && (
          <div className="dock">
            <button className="btn primary" type="button" disabled={!view.players.length} onClick={() => press((g) => start(g))}>Start with {view.players.length} {view.players.length === 1 ? 'player' : 'players'}</button>
            <button className="btn" type="button" onClick={() => once(() => setSetup(true))}>Change the game</button>
          </div>
        )}
        {view.phase === 'pick' && !showing && !done && (other || ruled) && (
          <section className="gmbar" aria-label="Game master">
            <div className="row">
              {other && <button className="btn quiet" type="button" onClick={() => once(() => setChoosingFor(choosing ? null : { turn: view.turn, id: other }))}>{choosing ? `Let ${nameOf(other)} choose` : `Choose for ${nameOf(other)}`}</button>}
              {undoButton}
            </div>
          </section>
        )}
        {/* Someone who has left is a tap or two from being taken off. */}
        {(view.phase === 'lobby' || view.phase === 'over' || (view.phase === 'pick' && !showing)) && away.length > 0 && (
          <button className="link offline" type="button" onClick={() => showPlayers(away.length === 1 ? away[0].id : '')}>{away.length === 1 ? `${away[0].name} is offline. Remove?` : `${away.length} players are offline. Remove?`}</button>
        )}
        {showing && <div className="dock"><button className="btn primary" type="button" onClick={() => press(skip)}>Go on</button>{undoButton}</div>}
        {done && !showing && <div className="dock"><button className="btn primary" type="button" onClick={() => press(finish)}>Final scores</button>{undoButton}</div>}
        {view.phase === 'over' && (
          <div className="dock ends">
            <button className="btn primary" type="button" onClick={() => once(() => setSetup(true))}>Another round</button>
            <button className="btn quiet" type="button" onClick={() => once(() => setMenu('history'))}>History</button>
            {view.asked < view.total && <button className="btn quiet" type="button" onClick={() => press(playOn)}>Back to the board</button>}
          </div>
        )}
        {!showing && !guessing && theirs && (view.phase === 'judge' || (view.phase === 'ask' && view.up)) && <section className="gmbar" aria-label="Game master">{takeOverRow}</section>}
        {!showing && (guessing ? view.phase === 'ask' || view.phase === 'judge' : view.phase === 'ask' && !view.up && (!mine || !!clip || !!view.question?.sound || !!view.found)) && (
          <section className="gmbar" aria-label="Game master">
            {guessing ? (
              <>
                <h2>{view.phase === 'judge' ? closest(view) : toGuess.length ? `Waiting for ${toGuess.length > 3 ? `${toGuess.length} players` : toGuess.map((p) => (p.id === me ? 'you' : p.name)).join(', ')}` : 'Every guess is in'}</h2>
                <div className="row">
                  {view.phase === 'judge' ? <button className="btn primary" type="button" onClick={() => press(toBoard)}>Back to the board</button>
                    : <button className={`btn${toGuess.length ? '' : ' primary'}`} type="button" {...stay} onClick={() => press(reveal)}>Show answer to everyone</button>}
                </div>
              </>
            ) : view.question?.own && !view.judge && Date.now() < view.openAt ? (
              <>
                <h2>Make one up, say it out loud</h2>
                <div className="row tight">
                  <button className="btn primary" type="button" {...stay} onClick={() => press(openNow)}>Open the buzzers</button>
                  <button className="btn quiet" type="button" onClick={() => press(drop)}>Skip</button>
                </div>
              </>
            ) : view.found && Date.now() < view.openAt ? (
              // The first button's place is taken by one that does no harm once the wait is over.
              <div className="row tight">
                <button className="btn primary" type="button" onClick={() => press(openNow)}>Open the buzzers</button>
                {undoButton}
              </div>
            ) : clip ? (
              <div className="row tight">
                <button className={`btn${heardSong ? '' : ' primary'}`} type="button" onClick={() => once(() => setSong({ turn: view.turn, times: heardSong + 1 }))}>{heardSong ? 'Play again' : 'Play song'}</button>
                {!view.judge && <button className="btn" type="button" onClick={() => press(reveal)}>Show to all</button>}
                {undoButton || <button className="btn quiet" type="button" onClick={() => press(drop)}>Skip song</button>}
              </div>
            ) : (
              <div className="row tight">
                {!view.judge && <button className="btn" type="button" onClick={() => press(reveal)}>{view.question?.own ? 'Nobody got it' : 'Show answer to everyone'}</button>}
                {view.question?.sound && <button className="btn quiet" type="button" onClick={() => press(playSound)}>Play it again</button>}
                {undoButton}
              </div>
            )}
            {!guessing && takeOverRow}
          </section>
        )}
      </main>
    </>
  );
}
