import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { Question } from '../lib/game';
import { allowed, cardQuestion, CLOSEST, deal, DEFAULT_SETTINGS, EMOJIS, EMOJIS_TITLE, GENERAL_TITLE, MAX_SOURCES, OUT_LOUD, OUT_LOUD_TITLE, outLoud, quickMix, REGULAR, splitClosest, type GameSettings } from '../lib/gameSetup';
import { cleanCode, games, keepCode, ownCode, type QuestionSource } from '../lib/gameServer';
import { resolveImage } from '../lib/images';
import { EMOJI_PUZZLE, SCRAMBLE } from '../lib/match';
import { store } from '../lib/store';
import { DIFFICULTIES, SUBJECTS, subjectName } from '../lib/subjects';
import { kindsOf, loadOwnSongs, readLink, saveOwnSongs, songQuestions, TUNES, TUNES_TITLE, type OwnSong } from '../lib/tunes';
import type { BankCount } from '../lib/types';
import { Bar, FrontBar } from './GameFrame';

const SETTINGS_KEY = 'retrivia.game.settings';
const STEP = 5;
const MOST = 60;
/** The most packs that all get a row of their own. With more, the list shows those chosen, and offers the rest beside the categories. */
const PACK_ROWS = 4;
const ANSWER_SECONDS = [5, 10, 15, 0];

function savedSettings(): GameSettings | null {
  try { const raw = localStorage.getItem(SETTINGS_KEY); return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : null; } catch { return null; }
}
const keepSettings = (s: GameSettings) => { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch { /* the choices just are not remembered */ } };
const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

/** Questions from the shared bank, a batch for each level so that none is missing. Emoji puzzles and word scrambles come only from a source of their own. */
async function regularQuestions(s: GameSettings): Promise<Question[]> {
  const levels = s.levels.length ? s.levels : DIFFICULTIES.map((d) => d.id);
  const batches = await Promise.all(levels.map((level) => store.sampleCards(s.general ? [] : s.subjects, [level], 50)));
  return batches.flat().filter((c) => !EMOJI_PUZZLE.test(c.question) && !SCRAMBLE.test(c.question)).map((c) => ({ ...cardQuestion(c, s.general ? GENERAL_TITLE : subjectName(c.subject), resolveImage(c.image)), subject: c.subject }));
}

/** The decks that are played only when they are chosen, which the list to add from has a part of its own for. */
const isPuzzle = (s: QuestionSource) => s.kind === 'deck' && (s.id === EMOJIS || s.title.startsWith('Emoji ') || s.title === 'Word scramble');

/** Every deck of emoji puzzles as one more source. Each deck can still be chosen by itself. */
function withEmojis(found: QuestionSource[]): QuestionSource[] {
  const decks = found.filter((s) => s.kind === 'deck' && s.title.startsWith('Emoji '));
  if (!decks.length) return found;
  const load = async () => (await Promise.all(decks.map((s) => s.load()))).flat().map((q) => ({ ...q, row: EMOJIS_TITLE }));
  return [{ id: EMOJIS, kind: 'deck', title: EMOJIS_TITLE, description: '', size: decks.reduce((n, s) => n + s.size, 0), load }, ...found];
}

/** Adds and removes the host's own songs. */
function OwnSongs({ songs, onChange }: { songs: OwnSong[]; onChange: (songs: OwnSong[]) => void }) {
  const [link, setLink] = useState('');
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [start, setStart] = useState('');
  const clip = readLink(link);
  function add(e: FormEvent) {
    e.preventDefault();
    if (!clip || !title.trim()) return;
    onChange([...songs.filter((s) => s.video !== clip.video), { video: clip.video, start: start ? Math.max(0, Number(start)) : clip.start, title: title.trim(), artist: artist.trim() }]);
    setLink(''); setTitle(''); setArtist(''); setStart('');
  }
  return (
    <div className="fill">
      <form className="own" onSubmit={add}>
        <label htmlFor="song-link">Link from YouTube or YouTube Music <input type="url" id="song-link" autoComplete="off" value={link} onChange={(e) => setLink(e.target.value)} /></label>
        {link.trim() && !clip && <p className="msg err">That is not a link to a song on YouTube.</p>}
        <label htmlFor="song-title">Title of the song <input type="text" id="song-title" autoComplete="off" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        <div className="pair">
          <label htmlFor="song-artist">Artist <input type="text" id="song-artist" autoComplete="off" maxLength={80} placeholder="Worth half" value={artist} onChange={(e) => setArtist(e.target.value)} /></label>
          <label htmlFor="song-start">Start at second <input type="number" id="song-start" min={0} inputMode="numeric" placeholder={String(clip?.start ?? 0)} value={start} onChange={(e) => setStart(e.target.value)} /></label>
        </div>
        <button className="btn" type="submit" disabled={!clip || !title.trim()}>Add this song</button>
      </form>
      {songs.map((s) => <div key={s.video} className="row"><span className="grow">{s.title}</span><button className="link danger" type="button" onClick={() => onChange(songs.filter((o) => o !== s))}>Remove</button></div>)}
    </div>
  );
}

/**
 * Everything the host chooses before a game. `again` is set for another round with the same players,
 * who keep the code they joined with, and `onHome` then asks before leaving them. `used` holds the questions already asked on this device.
 */
export default function GameSetup({ again, editing = false, used, onReady, onBack, onHome, onHistory, report }: { again: boolean; onHistory?: () => void; /** With `again`, before the first question: the same game dealt afresh. */ editing?: boolean; onBack?: () => void; onHome?: () => void; used: ReadonlySet<string>; onReady: (code: string, settings: GameSettings, questions: Question[]) => Promise<void>; report: (e: unknown) => void }) {
  const [settings, setSettings] = useState<GameSettings>(() => savedSettings() ?? DEFAULT_SETTINGS);
  const [sources, setSources] = useState<QuestionSource[] | null>(null);
  const [loaded, setLoaded] = useState<Record<string, Question[]>>({});
  const [failed, setFailed] = useState<string[]>([]);
  const [counts, setCounts] = useState<BankCount[]>([]);
  const [code, setCode] = useState(ownCode);
  const [busy, setBusy] = useState(false);
  /** One screen each, so that none has to scroll. */
  const [page, setPage] = useState<'start' | 'questions' | 'kinds' | 'songs' | 'own' | 'rules'>('start');
  /** Changed since the list was opened. They keep their rows at 0, so that no other row moves under the thumb. */
  const [touched, setTouched] = useState<string[]>([]);
  const [problem, setProblem] = useState('');
  const [filling, setFilling] = useState('');
  const [own, setOwn] = useState<OwnSong[]>(loadOwnSongs);
  const set = (change: Partial<GameSettings>) => { changed.current = true; setSettings((s) => ({ ...s, ...change })); };

  useEffect(() => {
    Promise.all([games.sources().then(withEmojis), store.bankCounts()]).then(([found, bank]) => {
      setSources(found);
      setCounts(bank);
      const known = new Set([CLOSEST, REGULAR, TUNES, OUT_LOUD, ...found.map((s) => s.id)]);
      setSettings((s) => {
        const mix = Object.fromEntries(Object.entries(s.mix).filter(([id]) => known.has(id)));
        if (Object.keys(mix).length) return { ...s, mix };
        const pack = found.find((x) => x.kind === 'pack' && x.size > 0);
        return { ...s, mix: pack ? { [pack.id]: 10, ...(bank.length ? { [REGULAR]: 10 } : {}) } : { [REGULAR]: 20 } };
      });
    }).catch(report);
  }, [report]);

  // Kept as they are made, because the way home is on every screen.
  const changed = useRef(false);
  useEffect(() => { if (changed.current) keepSettings(settings); }, [settings]);

  // A chosen source is loaded at once, so the number of questions shown is the real one, and every pack is, to find the closest-guess questions.
  const chosen = Object.keys(settings.mix);
  useEffect(() => {
    for (const s of sources ?? []) {
      if ((s.kind === 'pack' || s.id in settings.mix) && !(s.id in loaded)) s.load().then((qs) => setLoaded((l) => ({ ...l, [s.id]: qs }))).catch((err) => {
        // Given up on until the choices change, so that one pack which won't load doesn't hold up the game.
        setFailed((f) => (f.includes(s.id) ? f : [...f, s.id]));
        report(err);
      });
    }
  }, [sources, settings.mix, loaded, report]);

  const ready = useMemo(() => splitClosest(loaded), [loaded]);
  const songs = useMemo(() => songQuestions(settings.songs, own), [settings.songs, own]);
  const left = useMemo(() => {
    const out: Record<string, number> = { [REGULAR]: counts.filter((c) => (settings.general || !settings.subjects.length || settings.subjects.includes(c.subject)) && (!settings.levels.length || settings.levels.includes(c.difficulty))).reduce((n, c) => n + Number(c.questions), 0), [TUNES]: allowed(songs, settings, used).length, [OUT_LOUD]: MOST };
    for (const [id, qs] of Object.entries(ready)) out[id] = allowed(qs, settings, used).length;
    return out;
  }, [counts, ready, settings, songs, used]);

  async function fill(source: QuestionSource, file: File) {
    setProblem(''); setFilling('Reading the file…');
    try {
      await source.fill!(JSON.parse(await file.text()), (done, of) => setFilling(`${source.title}: ${done} of ${of} pictures and sounds`));
      setLoaded(({ [source.id]: _, ...rest }) => rest);
      setSources(withEmojis(await games.sources()));
      setFilling('');
    } catch (err) { setFilling(''); setProblem(`${source.title} did not load. ${err instanceof Error ? err.message : ''}`); }
  }

  const take = (id: string) => Math.min(settings.mix[id] ?? 0, left[id] ?? settings.mix[id] ?? 0);
  const total = chosen.reduce((n, id) => n + take(id), 0);
  const titleOf = (id: string) => (id === REGULAR ? (settings.general ? GENERAL_TITLE : 'Regular questions') : id === CLOSEST ? 'Closest guess' : id === TUNES ? TUNES_TITLE : id === OUT_LOUD ? OUT_LOUD_TITLE : sources?.find((s) => s.id === id)?.title ?? '');
  const change = (id: string, by: number, button: Element) => {
    setTouched((t) => (t.includes(id) ? t : [...t, id]));
    const next = Math.max(0, Math.min((settings.mix[id] ?? 0) + by, left[id] ?? MOST, (settings.mix[id] ?? 0) + MOST - total));
    const { [id]: _, ...rest } = settings.mix;
    set({ mix: next ? { ...settings.mix, [id]: next } : rest });
    // The button for the songs takes room from the list, which could push this row out of sight.
    if (id === TUNES) requestAnimationFrame(() => button.scrollIntoView({ block: 'nearest' }));
  };
  const fillable = (id: string) => sources?.find((s) => s.id === id && s.fill && !s.size);
  const packs = (sources ?? []).filter((s) => s.kind === 'pack');
  const offered = [...(packs.length > PACK_ROWS ? packs.filter((s) => settings.mix[s.id] || touched.includes(s.id) || (s.fill && !s.size)) : packs).map((s) => s.id), REGULAR, ...(ready[CLOSEST].length || settings.mix[CLOSEST] ? [CLOSEST] : []), TUNES, ...(sources?.some((s) => s.id === EMOJIS) ? [EMOJIS] : []), OUT_LOUD];
  const rows = [...new Set([...offered, ...chosen, ...touched])];
  const more = (sources ?? []).filter((s) => !rows.includes(s.id));

  const quick = quickMix(sources ?? [], TUNES);
  const isQuick = settings.general && settings.pictures && chosen.length === Object.keys(quick).length && chosen.every((id) => settings.mix[id] === quick[id]);
  /** A chosen source that is still on its way would be dealt as empty. */
  const loading = chosen.some((id) => sources?.some((s) => s.id === id) && !(id in loaded) && !failed.includes(id));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || !total || loading) return;
    setBusy(true); setProblem('');
    keepSettings(settings);
    try {
      const board = deal(await Promise.all(chosen.map(async (id) => ({
        title: id === REGULAR ? 'Mixed bag' : titleOf(id), count: take(id),
        questions: allowed(id === REGULAR ? await regularQuestions(settings) : id === TUNES ? (chosen.length > 1 ? songs.map((q) => ({ ...q, row: TUNES_TITLE })) : songs) : id === OUT_LOUD ? outLoud(take(id)) : ready[id] ?? [], settings, used),
      }))));
      if (!board.length) throw new Error('Those choices leave no questions. Add another source or level.');
      await onReady(cleanCode(code), settings, board);
      if (!again) keepCode(cleanCode(code));
    } catch (err) { setProblem(err instanceof Error ? err.message : 'Something went wrong. Try again.'); } finally { setBusy(false); }
  }

  const names = (list: string[], none: string) => (list.length ? list.join(', ') : none);
  const rules = [names(DIFFICULTIES.filter((d) => settings.levels.includes(d.id)).map((d) => d.name), 'Every level'), settings.answerSeconds ? `${settings.answerSeconds} seconds to answer` : 'No time limit', settings.losePoints ? 'a miss loses points' : 'a miss costs nothing'].join(', ');
  const kinds = [settings.general ? `${GENERAL_TITLE} in one row` : names(settings.subjects.map(subjectName), 'A row for each subject'), settings.pictures ? 'pictures' : 'no pictures', settings.sounds ? 'tunes' : 'no tunes'].join(', ');
  const count = `${total} ${total === 1 ? 'question' : 'questions'}`;

  if (page !== 'start') {
    return (
      <>
        <Bar onHome={onHome} />
        <div className="screen">
          {page === 'questions' && (
            <>
              <h2>Questions</h2>
              <div className="mix fill" role="group" aria-label="Questions from">
                {sources === null && <p role="status">Loading the packs…</p>}
                {sources !== null && rows.map((id) => (
                  <div key={id} className="mixrow">
                    <span><b>{titleOf(id)}</b><small>{id === OUT_LOUD ? 'The judge asks it out loud' : left[id] === undefined ? '' : `${left[id].toLocaleString()} to draw from`}</small></span>
                    <button type="button" className="btn quiet" aria-label={`Fewer from ${titleOf(id)}`} disabled={!settings.mix[id]} onClick={(e) => change(id, -STEP, e.currentTarget)}>−</button>
                    <output>{take(id)}</output>
                    <button type="button" className="btn quiet" aria-label={`More from ${titleOf(id)}`} disabled={total >= MOST || left[id] === 0 || (!settings.mix[id] && chosen.length >= MAX_SOURCES)} onClick={(e) => change(id, STEP, e.currentTarget)}>+</button>
                    {fillable(id) && <label className="link">Load its questions from a file<input type="file" accept=".json,application/json" disabled={filling !== ''} onChange={(e) => { const f = e.target.files?.[0]; if (f) void fill(fillable(id)!, f); e.target.value = ''; }} /></label>}
                  </div>
                ))}
              </div>
              {filling && <p role="status">{filling}</p>}
              {problem && <p className="msg err" role="alert">{problem}</p>}
              {more.length > 0 && (chosen.length >= MAX_SOURCES ? <p>{MAX_SOURCES} is the most for one game. Take one down to 0 to add another.</p> : (
                <select aria-label="Add a category" value="" onChange={(e) => change(e.target.value, STEP, e.currentTarget)}>
                  <option value="">{more.some((s) => s.kind === 'pack') ? 'Add a pack or category…' : 'Add a category…'}</option>
                  {['Packs', 'Puzzles', 'Categories'].map((part) => {
                    const some = more.filter((s) => part === (s.kind === 'pack' ? 'Packs' : isPuzzle(s) ? 'Puzzles' : 'Categories'));
                    return some.length > 0 && <optgroup key={part} label={part}>{some.map((s) => <option key={s.id} value={s.id}>{s.title} ({s.size})</option>)}</optgroup>;
                  })}
                </select>
              ))}
              {settings.mix[TUNES] !== undefined && <button type="button" className="choice" onClick={() => setPage('songs')}><span><b>Songs for {TUNES_TITLE}</b><small>{names(settings.songs, 'Any decade and genre')}</small></span></button>}
              <button type="button" className="choice" onClick={() => setPage('kinds')}><span><b>Subjects and kinds</b><small>{kinds}</small></span></button>
            </>
          )}
          {page === 'rules' && (
            <>
              <h2>Rules</h2>
              <div className="fill">
                <fieldset className="picks">
                  <legend>Difficulty</legend>
                  {DIFFICULTIES.map((d) => <button key={d.id} type="button" className="pick" aria-pressed={settings.levels.includes(d.id)} onClick={() => set({ levels: toggle(settings.levels, d.id) })}>{d.name}</button>)}
                  <p className="msg plain">{settings.levels.length ? '' : 'All three. '}Easy is worth 100, medium 200 and hard 300.</p>
                </fieldset>
                <fieldset className="picks">
                  <legend>Time to answer after buzzing</legend>
                  {ANSWER_SECONDS.map((n) => <button key={n} type="button" className="pick" aria-pressed={settings.answerSeconds === n} onClick={() => set({ answerSeconds: n })}>{n ? `${n} seconds` : 'No limit'}</button>)}
                </fieldset>
                <label className="check"><input type="checkbox" checked={settings.losePoints} onChange={(e) => set({ losePoints: e.target.checked })} />A wrong answer loses the points</label>
              </div>
            </>
          )}
          {page === 'songs' && (
            <>
              <h2>{TUNES_TITLE}</h2>
              <div className="fill">
                <div className="picks" role="group" aria-label="Decades and genres">{kindsOf(own).map((k) => <button key={k} type="button" className="pick" aria-pressed={settings.songs.includes(k)} onClick={() => set({ songs: toggle(settings.songs, k) })}>{k}</button>)}</div>
                <p role="status">{songs.length} {songs.length === 1 ? 'song matches' : 'songs match'}. {settings.songs.length ? '' : 'Choose none for any. '}Songs play on this phone in YouTube's player, which shows the title: no peeking if you play too. Naming only the song or only the artist earns half the points.</p>
                <p>By using it you agree to <a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener">YouTube's terms</a>.</p>
              </div>
              <button type="button" className="choice" onClick={() => setPage('own')}><span><b>Your own songs</b><small>{own.length ? `${own.length} added` : 'None yet'}</small></span></button>
            </>
          )}
          {page === 'own' && (
            <>
              <h2>Your own songs</h2>
              <OwnSongs songs={own} onChange={(next) => { setOwn(next); saveOwnSongs(next); if (!next.length) set({ songs: settings.songs.filter((k) => kindsOf(next).includes(k)) }); }} />
            </>
          )}
          {page === 'kinds' && (
            <>
              <h2>Subjects and kinds</h2>
              <div className="picks" role="group" aria-label="Regular questions">
                <button type="button" className="pick" aria-pressed={settings.general} onClick={() => set({ general: true })}>One General trivia row</button>
                <button type="button" className="pick" aria-pressed={!settings.general} onClick={() => set({ general: false })}>Separate subjects</button>
              </div>
              <p>{settings.general ? 'The regular questions mix every subject in one row.' : 'Each subject has a row. Choose none for any.'}</p>
              <div className="fill">{!settings.general && <div className="picks" role="group" aria-label="Subjects">{SUBJECTS.map((s) => <button key={s.id} type="button" className="pick" aria-pressed={settings.subjects.includes(s.id)} onClick={() => set({ subjects: toggle(settings.subjects, s.id) })}>{s.name}</button>)}</div>}</div>
              <label className="check"><input type="checkbox" checked={settings.pictures} onChange={(e) => set({ pictures: e.target.checked })} />Picture questions</label>
              <label className="check"><input type="checkbox" checked={settings.sounds} onChange={(e) => set({ sounds: e.target.checked })} />Questions with a tune</label>
            </>
          )}
          <div className="dock"><button className="btn primary" type="button" onClick={() => setPage(page === 'own' ? 'songs' : page === 'kinds' || page === 'songs' ? 'questions' : 'start')}>Done</button><p role="status">{count}</p></div>
        </div>
      </>
    );
  }

  return (
    <>
      {again ? <Bar onHome={onHome}><button className="barbtn" type="button" onClick={onBack}>{editing ? 'Back to the game' : 'Back to the scores'}</button></Bar> : <FrontBar />}
      <form className="screen" onSubmit={submit}>
        <div className="fill">
          <h2>{editing ? 'Change the game' : again ? 'Another round' : 'Start a game'}</h2>
          {!again && (
            <div className="pair">
              <label htmlFor="game-code">Code to join <input type="text" id="game-code" required minLength={4} maxLength={12} autoComplete="off" autoCapitalize="characters" value={code} onChange={(e) => setCode(e.target.value)} /></label>
              <label htmlFor="host-name">Your name <input type="text" id="host-name" maxLength={16} autoComplete="off" placeholder="Empty if not playing" value={settings.hostName} onChange={(e) => set({ hostName: e.target.value })} /></label>
            </div>
          )}
          <button type="button" className="choice" aria-pressed={isQuick} disabled={sources === null} onClick={() => set({ mix: quick, general: true, pictures: true })}><span><b>Quick mix{isQuick ? ' ✓' : ''}</b><small>{sources === null ? 'Loading the packs…' : <>No choosing: {Object.keys(quick).map((id) => (id === REGULAR ? GENERAL_TITLE : titleOf(id))).join(', ')}</>}</small></span></button>
          <button type="button" className="choice" onClick={() => { setTouched([]); setPage('questions'); }}><span><b>Questions</b><small>{sources === null ? 'Loading the packs…' : names(chosen.filter(take).map((id) => `${take(id)} ${titleOf(id)}`), 'None yet')}</small></span></button>
          <button type="button" className="choice" onClick={() => setPage('rules')}><span><b>Rules</b><small>{rules}</small></span></button>
          <div className="master">
            <b id="master-label">Game master</b>
            <div className="picks" role="group" aria-labelledby="master-label">
              <button type="button" className="pick" aria-pressed={!settings.judging} onClick={() => set({ judging: false })}>One all game</button>
              <button type="button" className="pick" aria-pressed={settings.judging} onClick={() => set({ judging: true })}>Take turns</button>
            </div>
            <p>{settings.judging ? 'On each question, another player decides who is right.' : 'This phone decides who is right, all game.'}</p>
          </div>
          {problem && <p className="msg err" role="alert">{problem}</p>}
          {onHistory && <button type="button" className="link" onClick={onHistory}>Last game’s history</button>}
        </div>
        <div className="dock">
          <button className="btn primary" type="submit" disabled={busy || !total || loading || sources === null}>{editing ? 'Save changes' : again ? 'Deal the next round' : 'Open the game'}</button>
          <p role="status">{count}</p>
        </div>
      </form>
    </>
  );
}
