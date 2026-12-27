import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { correct, endGo, finish, GAME_NAME, guess, join, judge, newGame, pick, playOn, playSound, reveal, skip, start, tap, toBoard, type Game, type Question, type View } from '../lib/game';
import { hostRoom, type HostRoom, type HostState } from '../lib/gameRoom';
import { games, type Seat } from '../lib/gameServer';
import type { GameSettings } from '../lib/gameSetup';
import { soundPlayer } from '../lib/gameSound';
import { hear, type Heard } from '../lib/heard';
import GamePanel, { Scores, useScreenOn } from './GamePanel';
import GameSetup from './GameSetup';

const HOST_KEY = 'retrivia.game.hosting';
const USED_KEY = 'retrivia.game.used.trial5';
/** The game lives here, answers included, so a reload carries on where it was. `at` is when it last changed. */
interface Saved { seat: Seat; playing: boolean; game: Game; at: number }
/** A game left open for longer than this is over, so that a new evening does not start in the last one. */
const OLD_MS = 6 * 60 * 60 * 1000;
const lastGame = () => { const s = load<Saved | null>(HOST_KEY, null); return s && Date.now() - s.at < OLD_MS ? s : null; };
function load<T>(key: string, fallback: T): T { try { return JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback; } catch { return fallback; } }
function keep(key: string, value: unknown) { try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(value)); } catch { /* only a reload is affected */ } }

/** Starting and running a game. The host may play too, so the answer stays hidden here until everyone sees it. */
export default function GameHost({ report }: { report: (e: unknown) => void }) {
  const [saved, setSaved] = useState<Saved | null>(lastGame);
  const [used, setUsed] = useState<string[]>(() => load<string[]>(USED_KEY, []));
  const usedSet = useMemo(() => new Set(used), [used]);

  const open = useCallback(async (code: string, settings: GameSettings, questions: Question[]) => {
    const seat = await games.start(code);
    const at = Date.now();
    // Turns start at the time, so that a phone left open from an earlier game with this code never takes a new question for one it pressed for.
    const game = newGame(GAME_NAME, questions, rulesOf(settings), [], at);
    const playing = settings.hostName.trim() !== '';
    const next = { seat, playing, game: playing ? join(game, seat.player, settings.hostName) : game, at };
    keep(HOST_KEY, next);
    setSaved(next);
  }, []);
  const asked = useCallback((id: string) => setUsed((u) => { if (u.includes(id)) return u; const next = [...u, id].slice(-2000); keep(USED_KEY, next); return next; }), []);
  const end = useCallback(() => { keep(HOST_KEY, null); setSaved(null); games.end().catch(report); }, [report]);

  if (!saved) return <GameSetup again={false} used={usedSet} onReady={open} report={report} />;
  return <Running key={saved.seat.seat} first={saved} used={usedSet} onAsked={asked} onEnd={end} report={report} />;
}

const HEARD: Record<Exclude<Heard, 'right'>, string> = { close: 'That is close. Tap Right or Wrong to go on.', wrong: 'No match. Tap Wrong to go on, or Right to count it anyway.' };

/**
 * For the host while a player is up: marks them, with or without checking what they said first. A right answer
 * counts at once, and the mark can be changed on the board. The host may be playing, so any other check never
 * shows the answer, and what is typed stays on this phone.
 */
function Verdict({ question, name, onRight, onWrong, onReveal }: { question: Question; name: string | null; onRight: () => void; onWrong: () => void; onReveal: () => void }) {
  const [said, setSaid] = useState('');
  const [heard, setHeard] = useState<Exclude<Heard, 'right'> | null>(null);
  const field = useRef<HTMLInputElement>(null);
  function check(e: FormEvent) {
    e.preventDefault();
    if (!said.trim()) return;
    const result = hear(said, question);
    if (result === 'right') { onRight(); return; }
    setHeard(result);
    // Puts the keyboard away, so the buttons are in sight.
    field.current?.blur();
  }
  return (
    <>
      <form className="row" onSubmit={check}>
        <input ref={field} type="text" className="grow" aria-label={name ? `What ${name} said` : 'What you said'} placeholder={name ? `What did ${name} say?` : 'What did you say?'} autoFocus autoComplete="off" autoCapitalize="none" spellCheck={false} enterKeyHint="go" maxLength={80} value={said} onChange={(e) => { setSaid(e.target.value); setHeard(null); }} />
        <button className="btn" type="submit" disabled={!said.trim()}>Check</button>
      </form>
      {heard && <p className={`heard ${heard}`} role="status">{HEARD[heard]}</p>}
      <div className="row">
        <button className={`btn${heard === 'close' ? ' primary' : ''}`} type="button" onClick={onRight}>Right</button>
        <button className={`btn${heard ? ' primary' : ''}`} type="button" onClick={onWrong}>Wrong</button>
        <button className="btn quiet" type="button" onClick={onReveal}>Show the answer</button>
      </div>
    </>
  );
}

function closest(view: View): string {
  const names = view.players.filter((p) => view.marks[p.id] === 'right').map((p) => p.name);
  return names.length > 1 ? `${names.join(' and ')} tied` : names.length ? `${names[0]} was closest` : 'Nobody gets the points';
}

const rulesOf = (s: GameSettings) => ({ losePoints: s.losePoints, answerMs: s.answerSeconds * 1000 });

function Running({ first, used, onAsked, onEnd, report }: { first: Saved; used: ReadonlySet<string>; onAsked: (id: string) => void; onEnd: () => void; report: (e: unknown) => void }) {
  const [state, setState] = useState<HostState | null>(null);
  const [setup, setSetup] = useState(false);
  const [locked, setLocked] = useState(false);
  const [ending, setEnding] = useState(false);
  const [playing, setPlaying] = useState(first.playing);
  const [name, setName] = useState('');
  const plays = useRef(first.playing);
  const room = useRef<HostRoom | null>(null);
  const seat = useRef(first.seat);
  const [player] = useState(soundPlayer);
  const me = playing ? first.seat.player : null;
  useScreenOn();

  useEffect(() => {
    const r = hostRoom(games.open, seat.current.channel, load<Saved>(HOST_KEY, first).game, first.seat.player, (s) => {
      setState(s);
      keep(HOST_KEY, { seat: seat.current, playing: plays.current, game: s.game, at: Date.now() });
    });
    room.current = r;
    let hiddenAt = 0;
    const seen = () => { if (document.visibilityState !== 'visible') hiddenAt = Date.now(); else if (Date.now() - hiddenAt > 3000) r.wake(); };
    document.addEventListener('visibilitychange', seen);
    window.addEventListener('online', r.wake);
    return () => { document.removeEventListener('visibilitychange', seen); window.removeEventListener('online', r.wake); r.close(); player.stop(); };
  }, [first, player]);

  const view = state?.view;
  const questionId = state?.game.question?.id;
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
  const nameOf = (id: string | null) => view.players.find((p) => p.id === id)?.name ?? '';

  function playToo(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    plays.current = true; setPlaying(true);
    act((g) => join(g, first.seat.player, name));
  }
  async function removePlayer(id: string) {
    try {
      const channel = await games.remove(id);
      seat.current = { ...seat.current, channel };
      room.current?.moveWithout(id, channel);
    } catch (e) { report(e); }
  }
  function lock(on: boolean) { games.lock(on).then(() => setLocked(on)).catch(report); }
  async function share() {
    const url = `${window.location.origin}/#join-${seat.current.code}`;
    try { if (navigator.share) await navigator.share({ title: GAME_NAME, url }); else await navigator.clipboard.writeText(url); } catch { /* closed without sharing */ }
  }

  if (setup) {
    return <GameSetup again used={used} report={report} onReady={async (_, settings, questions) => { act((g) => newGame(GAME_NAME, questions, rulesOf(settings), g.players, g.turn)); setSetup(false); }} />;
  }

  const guessing = !!view.question?.unit;
  const toGuess = guessing && view.phase === 'ask' ? view.players.filter((p) => view.buzzers[p.id] === 'ready') : [];
  // After a closest guess anyone can be given the points, such as a player whose phone gave out.
  const markable = view.phase === 'pick' || (view.phase === 'judge' && guessing) ? view.players.filter((p) => view.marks[p.id] || guessing) : [];
  return (
    <main className="stack">
      {!state.up && <p className="notice warn" role="status">Connecting…</p>}
      {view.phase === 'lobby' && (
        <section className="panel">
          <h2>On your phone, go to {window.location.host} and tap Join a game</h2>
          <p className="gamecode">{seat.current.code}</p>
          <p>{state.tvs ? 'The TV is connected.' : <>For a TV or laptop, go to the same address there, choose Open the TV screen and type the code.</>}</p>
          <div className="row">
            <button className="btn primary" type="button" disabled={!view.players.length} onClick={() => act((g) => start(g))}>Start with {view.players.length} {view.players.length === 1 ? 'player' : 'players'}</button>
            <button className="btn quiet" type="button" onClick={() => void share()}>Share the link</button>
          </div>
        </section>
      )}

      {view.phase !== 'lobby' && (
        <GamePanel view={view} me={me} seat={seat.current} offset={0} tapped={false} guess={me && state.game.guesses[me] ? { value: state.game.guesses[me].value, arrived: true } : null} mayPick onTap={(at) => me && act((g, now) => tap(g, me, g.turn, at, now))} onGuess={(value) => me && act((g, now) => guess(g, me, g.turn, value, now, now))} onPick={(row, level) => act((g, now) => pick(g, row, level, now))} onSkip={() => act(skip)} />
      )}

      {(view.phase === 'ask' || view.phase === 'judge') && (
        <section className="panel gmbar" aria-label="Game master">
          {guessing ? (
            <>
              <h2>{view.phase === 'judge' ? closest(view) : toGuess.length ? `Waiting for ${toGuess.length > 3 ? `${toGuess.length} players` : toGuess.map((p) => (p.id === me ? 'you' : p.name)).join(', ')}` : 'Every guess is in'}</h2>
              <div className="row">
                {view.phase === 'judge' ? <button className="btn primary" type="button" onClick={() => act(toBoard)}>Back to the board</button>
                  : <button className={`btn${toGuess.length ? '' : ' primary'}`} type="button" onClick={() => act(reveal)}>Show the answer</button>}
              </div>
            </>
          ) : view.phase === 'judge' ? (
            <>
              <h2>{view.up === me ? 'Were you right? Ask the room.' : `Was ${nameOf(view.up)} right?`}</h2>
              <div className="row">
                <button className="btn primary" type="button" onClick={() => act((g, now) => judge(g, 'right', now))}>Right</button>
                <button className="btn" type="button" onClick={() => act((g, now) => judge(g, 'wrong', now))}>Wrong</button>
              </div>
            </>
          ) : view.up && state.game.question ? (
            <Verdict key={view.turn} question={state.game.question} name={view.up === me ? null : nameOf(view.up)} onRight={() => act((g, now) => judge(reveal(g, now), 'right', now))} onWrong={() => act((g, now) => endGo(g, now, view.players.filter((p) => view.buzzers[p.id] === 'away').map((p) => p.id)))} onReveal={() => act(reveal)} />
          ) : (
            <div className="row">
              {Object.keys(view.marks).length > 0 && <h2 className="wide">Wait for another buzz, or show the answer to go on</h2>}
              <button className="btn primary" type="button" onClick={() => act(reveal)}>Show the answer</button>
              {view.question?.sound && <button className="btn quiet" type="button" onClick={() => act(playSound)}>Play it again</button>}
            </div>
          )}
        </section>
      )}
      {markable.length > 0 && (
        <details className="panel">
          <summary>{guessing ? 'Change who was closest' : 'Change a mark'}</summary>
          {markable.map((p) => (
            <div key={p.id} className="row">
              <span className="grow">{p.name}</span>
              {guessing ? <button className="btn quiet" type="button" onClick={() => act((g, now) => correct(g, p.id, view.marks[p.id] === 'right' ? 'wrong' : 'right', now))}>{view.marks[p.id] === 'right' ? 'Take the points' : 'Give the points'}</button> : (
                <>
                  <button className="btn quiet" type="button" disabled={view.marks[p.id] === 'right'} onClick={() => act((g, now) => correct(g, p.id, 'right', now))}>Right</button>
                  <button className="btn quiet" type="button" disabled={view.marks[p.id] === 'wrong'} onClick={() => act((g, now) => correct(g, p.id, 'wrong', now))}>Wrong</button>
                </>
              )}
            </div>
          ))}
        </details>
      )}

      <section className="panel">
        {view.phase !== 'lobby' && <p>Code <b>{seat.current.code}</b>. {state.tvs ? 'The TV is connected.' : 'No TV is connected.'}</p>}
        <Scores view={view} me={me}>{(id) => <>{id !== me && <button className="link danger" type="button" onClick={() => void removePlayer(id)}>Remove</button>}</>}</Scores>
        {!view.players.length && <p>Nobody has joined yet.</p>}
        {!me && view.phase !== 'over' && (
          <form className="row" onSubmit={playToo}>
            <label className="grow" htmlFor="host-name">You are not playing. To get a buzzer, type your name.<input type="text" id="host-name" autoComplete="nickname" maxLength={16} value={name} onChange={(e) => setName(e.target.value)} /></label>
            <button className="btn" type="submit" disabled={!name.trim()}>Play too</button>
          </form>
        )}
        <label className="check"><input type="checkbox" checked={locked} onChange={(e) => lock(e.target.checked)} />Lock the game, so nobody else can join</label>
        <div className="row">
          {view.phase === 'pick' && <button className={`btn${view.asked === view.total ? ' primary' : ' quiet'}`} type="button" onClick={() => act(finish)}>Final scores</button>}
          {view.phase === 'over' && <button className="btn primary" type="button" onClick={() => setSetup(true)}>Another round</button>}
          {view.phase === 'over' && view.asked < view.total && <button className="btn quiet" type="button" onClick={() => act(playOn)}>Back to the board</button>}
          {ending
            ? <><button className="btn danger" type="button" onClick={onEnd}>End it for everyone</button><button className="btn quiet" type="button" onClick={() => setEnding(false)}>Keep playing</button></>
            : <button className="btn quiet" type="button" onClick={() => setEnding(true)}>End the game</button>}
        </div>
      </section>
    </main>
  );
}
