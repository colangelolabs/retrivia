import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { endGo, finish, GAME_NAME, join, judge, newGame, pick, playOn, playSound, reveal, setMark, start, tap, type Clip, type Game, type Mark, type Question } from '../lib/game';
import { hostRoom, type HostRoom, type HostState } from '../lib/gameRoom';
import { games, type Seat } from '../lib/gameServer';
import type { GameSettings } from '../lib/gameSetup';
import { soundPlayer } from '../lib/gameSound';
import { hear, hearTune, type Heard } from '../lib/heard';
import { playerAddress } from '../lib/tunes';
import GamePanel, { Scores, useScreenOn } from './GamePanel';
import GameSetup from './GameSetup';

const HOST_KEY = 'retrivia.game.hosting';
const USED_KEY = 'retrivia.game.used';
/** The game lives here, answers included, so a reload carries on where it was. */
interface Saved { seat: Seat; playing: boolean; game: Game }
function load<T>(key: string, fallback: T): T { try { return JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback; } catch { return fallback; } }
function keep(key: string, value: unknown) { try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(value)); } catch { /* only a reload is affected */ } }

/** Starting and running a game. The host may play too, so the answer stays hidden here until everyone sees it. */
export default function GameHost({ report }: { report: (e: unknown) => void }) {
  const [saved, setSaved] = useState<Saved | null>(() => load<Saved | null>(HOST_KEY, null));
  const [used, setUsed] = useState<string[]>(() => load<string[]>(USED_KEY, []));
  const usedSet = useMemo(() => new Set(used), [used]);

  const open = useCallback(async (code: string, settings: GameSettings, questions: Question[]) => {
    const seat = await games.start(code);
    const game = newGame(GAME_NAME, questions, rulesOf(settings));
    const playing = settings.hostName.trim() !== '';
    const next = { seat, playing, game: playing ? join(game, seat.player, settings.hostName) : game };
    keep(HOST_KEY, next);
    setSaved(next);
  }, []);
  const asked = useCallback((id: string) => setUsed((u) => { if (u.includes(id)) return u; const next = [...u, id].slice(-2000); keep(USED_KEY, next); return next; }), []);
  const end = useCallback(() => { keep(HOST_KEY, null); setSaved(null); games.end().catch(report); }, [report]);

  if (!saved) return <GameSetup again={false} used={usedSet} onReady={open} report={report} />;
  return <Running key={saved.seat.seat} first={saved} used={usedSet} onAsked={asked} onEnd={end} report={report} />;
}

const HEARD: Record<Heard, string> = { right: 'That is right.', close: 'That is close. You decide.', wrong: 'No match. You can still count it.' };
function compare(said: string, q: Question): { mark: Heard | 'half'; says: string } {
  if (!q.artist) { const mark = hear(said, q); return { mark, says: HEARD[mark] }; }
  const { song, artist } = hearTune(said, q.answer, q.artist);
  if (song === 'right' && artist === 'right') return { mark: 'right', says: 'That is the song and the artist.' };
  if (song === 'right' || artist === 'right') {
    const [got, other] = song === 'right' ? ['song', artist] : ['artist', song];
    return { mark: 'half', says: `That is the ${got}. The ${got === 'song' ? 'artist' : 'song'} ${other === 'close' ? 'is close, so you decide' : 'is not a match'}.` };
  }
  const mark = song === 'close' || artist === 'close' ? 'close' : 'wrong';
  return { mark, says: HEARD[mark] };
}
/** The marks a host can give, with the words on their buttons. */
const marksFor = (q: Question | null): [Mark, string][] => (q?.artist ? [['right', 'Both'], ['half', 'Just one'], ['wrong', 'Wrong']] : [['right', 'Right'], ['wrong', 'Wrong']]);

/**
 * For the host while a player is up: marks them, with or without checking what they said first. The host may
 * be playing, so a check never shows the answer, and what is typed stays on this phone.
 */
function Verdict({ question, name, onMark, onReveal }: { question: Question; name: string | null; onMark: (mark: Mark) => void; onReveal: () => void }) {
  const [said, setSaid] = useState('');
  const [heard, setHeard] = useState<{ mark: Heard | 'half'; says: string } | null>(null);
  const field = useRef<HTMLInputElement>(null);
  function check(e: FormEvent) {
    e.preventDefault();
    if (!said.trim()) return;
    setHeard(compare(said, question));
    // Puts the keyboard away, so the buttons are in sight.
    field.current?.blur();
  }
  return (
    <>
      <form className="row" onSubmit={check}>
        <input ref={field} type="text" className="grow" aria-label={name ? `What ${name} said` : 'What you said'} placeholder={name ? `What did ${name} say?` : 'What did you say?'} autoFocus autoComplete="off" autoCapitalize="none" spellCheck={false} enterKeyHint="go" maxLength={80} value={said} onChange={(e) => { setSaid(e.target.value); setHeard(null); }} />
        <button className="btn" type="submit" disabled={!said.trim()}>Check</button>
      </form>
      {heard && <p className={`heard ${heard.mark}`} role="status">{heard.says}</p>}
      <div className="row">
        {marksFor(question).map(([mark, word]) => <button key={mark} className={`btn${heard?.mark === mark ? ' primary' : ''}`} type="button" onClick={() => onMark(mark)}>{word}</button>)}
        <button className="btn quiet" type="button" onClick={onReveal}>Show the answer</button>
      </div>
    </>
  );
}

/**
 * Where a song plays: YouTube's own player, untouched and with nothing over it, as YouTube's rules ask. It shows
 * the title, so it is kept away from the buzzer, for a host who plays along without looking.
 */
function Tune({ clip, playing }: { clip: Clip; playing: number }) {
  const src = playerAddress(clip);
  return (
    <section className="tune" aria-label="Song">
      {!src ? <p className="msg err">This song has no video that can be played.</p>
        : playing ? <iframe key={playing} title="YouTube player" src={src} allow="autoplay; encrypted-media" />
        : <p>The song plays up here, with its title. No peeking!</p>}
    </section>
  );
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
  /** The turn whose song has been played, and how often. */
  const [song, setSong] = useState({ turn: 0, times: 0 });
  const me = playing ? first.seat.player : null;
  useScreenOn();

  useEffect(() => {
    const r = hostRoom(games.open, seat.current.channel, load<Saved>(HOST_KEY, first).game, first.seat.player, (s) => {
      setState(s);
      keep(HOST_KEY, { seat: seat.current, playing: plays.current, game: s.game });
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

  // The player has to be in sight when it starts.
  const hasClip = state?.game.phase === 'ask' && !!state.game.question?.clip;
  useEffect(() => { if (hasClip) window.scrollTo(0, 0); }, [hasClip, questionId]);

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

  const nobodyLeft = view.phase === 'ask' && !view.up && view.players.every((p) => view.marks[p.id]);
  // Taken away as soon as someone is up, which stops the music.
  const clip = view.phase === 'ask' && !view.up ? state.game.question?.clip : undefined;
  const heardSong = song.turn === view.turn ? song.times : 0;
  const marks = marksFor(state.game.question);
  const triedLast = view.phase === 'pick' ? view.players.filter((p) => view.marks[p.id]) : [];
  return (
    <main className="stack">
      {!state.up && <p className="notice warn" role="status">Connecting…</p>}
      {view.phase === 'lobby' && (
        <section className="panel">
          <h2>Join at {window.location.host}</h2>
          <p className="gamecode">{seat.current.code}</p>
          <p>{state.tvs ? 'The TV is connected.' : <>For a TV or laptop, open <b>{window.location.host}/tv</b> there and type the code.</>}</p>
          <div className="row">
            <button className="btn primary" type="button" disabled={!view.players.length} onClick={() => act((g) => start(g))}>Start with {view.players.length} {view.players.length === 1 ? 'player' : 'players'}</button>
            <button className="btn quiet" type="button" onClick={() => void share()}>Share the link</button>
          </div>
        </section>
      )}

      {clip && <Tune clip={clip} playing={heardSong} />}
      {view.phase !== 'lobby' && (
        <GamePanel view={view} me={me} seat={seat.current} offset={0} tapped={false} mayPick onTap={(at) => me && act((g, now) => tap(g, me, g.turn, at, now))} onPick={(row, level) => act((g, now) => pick(g, row, level, now))} />
      )}

      {(view.phase === 'ask' || view.phase === 'judge') && (
        <section className="panel gmbar" aria-label="Game master">
          {view.phase === 'judge' ? (
            <>
              <h2>{view.up === me ? 'Were you right? Ask the room.' : state.game.question?.artist ? `What did ${nameOf(view.up)} get?` : `Was ${nameOf(view.up)} right?`}</h2>
              <div className="row">
                {marks.map(([mark, word]) => <button key={mark} className={`btn${mark === 'right' ? ' primary' : ''}`} type="button" onClick={() => act((g) => judge(g, mark))}>{word}</button>)}
              </div>
            </>
          ) : view.up && state.game.question ? (
            <Verdict key={view.turn} question={state.game.question} name={view.up === me ? null : nameOf(view.up)} onMark={(mark) => act((g, now) => (mark === 'wrong' ? endGo(g, now) : judge(reveal(g), mark)))} onReveal={() => act(reveal)} />
          ) : (
            <div className="row">
              {nobodyLeft && <h2 className="wide">Nobody is left to buzz</h2>}
              {clip && <button className={`btn${heardSong ? '' : ' primary'}`} type="button" onClick={() => setSong({ turn: view.turn, times: heardSong + 1 })}>{heardSong ? 'Play it again' : 'Play the song'}</button>}
              <button className={`btn${clip ? ' quiet' : ' primary'}`} type="button" onClick={() => act(reveal)}>Show the answer</button>
              {view.question?.sound && <button className="btn quiet" type="button" onClick={() => act(playSound)}>Play it again</button>}
            </div>
          )}
        </section>
      )}
      {triedLast.length > 0 && (
        <details className="panel">
          <summary>Change a mark</summary>
          {triedLast.map((p) => (
            <div key={p.id} className="row">
              <span className="grow">{p.name}</span>
              {marks.map(([mark, word]) => <button key={mark} className="btn quiet" type="button" disabled={view.marks[p.id] === mark} onClick={() => act((g) => setMark(g, p.id, mark))}>{word}</button>)}
            </div>
          ))}
        </details>
      )}

      <section className="panel">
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
