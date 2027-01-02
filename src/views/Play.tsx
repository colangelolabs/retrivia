import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import type { AppData } from '../App';
import { QuestionText, SubjectChips, snapCardToTop } from '../components/Question';
import { resolveImage } from '../lib/images';
import { checkAnswer } from '../lib/match';
import { plainMath } from '../lib/math';
import { compareAttempts, previousAttempt, rootOf } from '../lib/playStats';
import { store } from '../lib/store';
import { DIFFICULTIES, SUBJECTS, subjectName } from '../lib/subjects';
import type { BankCount, Card, RoundSummary } from '../lib/types';
import GameDoor from './GameDoor';
import { MathText } from '../components/MathText';

type Result = 'right' | 'wrong';
/** What happened on one question: the verdict and what the player answered ('' when they passed). */
interface Outcome { result: Result; given: string; helped: boolean; timedOut: boolean }

export type TimerMode = 'off' | 'relaxed' | 'fast';
const TIMERS: { id: TimerMode; name: string }[] = [{ id: 'off', name: 'Off' }, { id: 'relaxed', name: 'Relaxed' }, { id: 'fast', name: 'Fast' }];
const TIMER_KEY = 'retrivia.timer';

/**
 * Seconds allowed for a question: a base for thinking, plus time to read the question (about 15
 * characters a second), plus time to type the answer, plus a little for a picture.
 */
export function secondsFor(card: Pick<Card, 'question' | 'answer' | 'image'>, mode: TimerMode): number {
  if (mode === 'off') return 0;
  const base = mode === 'fast' ? 10 : 20;
  return Math.round(base + card.question.length / 15 + Math.min(card.answer.length * 0.25, 8) + (card.image ? 2 : 0));
}

function savedTimer(): TimerMode {
  try { const v = localStorage.getItem(TIMER_KEY); return v === 'relaxed' || v === 'fast' ? v : 'off'; } catch { return 'off'; }
}
type Phase =
  | { step: 'ask' }
  | { step: 'confirm'; suggestion: string; typed: string }
  | { step: 'answered'; result: Result; typed: string; timedOut: boolean };

/** The shape of an answer: first letter of each word, the rest blanked. Numbers show only their length. */
export function hintFor(answer: string): string {
  return answer.split(' ').map((w) => (/^\d/.test(w) ? w.replace(/[\p{L}\p{N}]/gu, '_') : w.slice(0, 1) + w.slice(1).replace(/[\p{L}\p{N}]/gu, '_'))).join('  ');
}

const percentOf = (r: RoundSummary) => (r.answered ? Math.round((r.correct / r.answered) * 100) : 0);
const whenOf = (iso: string) => new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
const shuffled = <T,>(list: T[]) => list.map((v) => [Math.random(), v] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]);

/** A quick round of random questions from the built-in library, filtered by subject and difficulty. */
export default function Play({ data }: { data: AppData }) {
  const [counts, setCounts] = useState<BankCount[] | null>(null);
  const [subjects, setSubjects] = useState<string[]>([]);
  const [levels, setLevels] = useState<number[]>([]);
  const [size, setSize] = useState(10);
  const [round, setRound] = useState<Card[] | null>(null);
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<Outcome[]>([]);
  const [phase, setPhase] = useState<Phase>({ step: 'ask' });
  const [typed, setTyped] = useState('');
  const [showChoices, setShowChoices] = useState(false);
  const [hinted, setHinted] = useState(false);
  const [timer, setTimer] = useState<TimerMode>(savedTimer);
  /** When the current question runs out, and how long it was given. Null when untimed. */
  const [timing, setTiming] = useState<{ cardId: string; ends: number; total: number } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  /** The first wrong answer on this question, once the one retry has been used. */
  const [firstTry, setFirstTry] = useState<string | null>(null);
  const [saved, setSaved] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  /** The saved record of the round being played, or null when saving it failed. */
  const [recording, setRecording] = useState<{ id: string; root: string | null } | null>(null);
  const [history, setHistory] = useState<RoundSummary[]>([]);
  /** How the last finished attempt at this question set went, shown on the score screen of a replay. */
  const [before, setBefore] = useState<{ percent: number; better: number; worse: number } | null>(null);
  const { report } = data;

  const loadHistory = useCallback(() => store.roundHistory(30).then((h) => (setHistory(h), h)), []);
  useEffect(() => { loadHistory().catch(report); }, [loadHistory, report]);

  useEffect(() => { store.bankCounts().then(setCounts).catch(report); }, [report]);

  const available = useMemo(() => (counts ?? [])
    .filter((c) => (!subjects.length || subjects.includes(c.subject)) && (!levels.length || levels.includes(c.difficulty)))
    .reduce((n, c) => n + Number(c.questions), 0), [counts, subjects, levels]);
  const perSubject = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of counts ?? []) m.set(c.subject, (m.get(c.subject) ?? 0) + Number(c.questions));
    return m;
  }, [counts]);

  const card = round?.[index] ?? null;
  const choices = useMemo(() => (card && card.distractors.length ? shuffled([card.answer, ...card.distractors]) : []), [card]);
  const mine = useMemo(() => new Set(data.cards.map((c) => c.id)), [data.cards]);

  /** Starts a fresh random round, or replays the question set of a past one. */
  async function start(replay?: RoundSummary) {
    setBusy(true);
    try {
      const cards = replay ? (await store.roundDetail(replay.id)).cards : await store.sampleCards(subjects, levels, size);
      if (replay && !cards.length) throw new Error('The questions from that round are no longer available.');
      const root = replay ? rootOf(replay) : null;
      // A round that cannot be saved is still playable; it just leaves no record.
      const id = cards.length
        ? await store.startRound({ cardIds: cards.map((c) => c.id), subjects: replay ? replay.subjects : subjects, difficulties: replay ? replay.difficulties : levels, timer, replayOf: root }).catch((e) => (report(e), null))
        : null;
      setRecording(id ? { id, root } : null); setBefore(null);
      setRound(cards); setIndex(0); setResults([]); setPhase({ step: 'ask' }); setTyped(''); setShowChoices(false); setHinted(false); setFirstTry(null);
    } catch (e) { report(e); } finally { setBusy(false); }
  }

  function settle(result: Result, text: string, timedOut = false) {
    setPhase({ step: 'answered', result, typed: text, timedOut });
    const helped = hinted || firstTry !== null;
    setResults((r) => [...r, { result, given: text, helped, timedOut }]);
    if (recording && card) {
      store.recordAnswer(recording.id, { position: index, card_id: card.id, result, given: text, helped, timed_out: timedOut }).catch(report);
    }
  }

  // When a round ends, refresh the list of past rounds and, for a replay, compare with the last attempt.
  const finished = round !== null && round.length > 0 && index >= round.length;
  useEffect(() => {
    if (!finished) return;
    let live = true;
    (async () => {
      const h = await loadHistory();
      const current = recording && h.find((r) => r.id === recording.id);
      const prev = current && recording.root ? previousAttempt(h, current) : null;
      if (!prev || !round) return;
      const was = (await store.roundDetail(prev.id)).answers;
      const now = results.map((r, i) => ({ position: i, card_id: round[i].id, result: r.result, given: r.given, helped: r.helped, timed_out: r.timedOut }));
      if (live) setBefore({ percent: percentOf(prev), ...compareAttempts(was, now) });
    })().catch(report);
    return () => { live = false; };
    // Runs once per finished round; results and round are complete by then.
  }, [finished]);

  function chooseTimer(mode: TimerMode) {
    setTimer(mode);
    try { localStorage.setItem(TIMER_KEY, mode); } catch { /* the choice just is not remembered */ }
  }

  // Start the clock when a question appears. Hints and the second try share the same window.
  useEffect(() => {
    if (!card || timer === 'off') { setTiming(null); return; }
    const total = secondsFor(card, timer) * 1000;
    setNow(Date.now());
    setTiming({ cardId: card.id, ends: Date.now() + total, total });
  }, [card, timer]);
  // A clock left over from the previous question must not count against the new one.
  const clock = timing && card && timing.cardId === card.id ? timing : null;

  const running = clock !== null && phase.step !== 'answered';
  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(() => setNow(Date.now()), 100);
    return () => window.clearInterval(t);
  }, [running]);

  // Out of time: the question is marked wrong, whatever was in the box.
  const left = clock ? Math.max(0, clock.ends - now) : 0;
  useEffect(() => {
    if (running && left === 0) settle('wrong', typed.trim(), true);
  });

  /** A wrong typed answer gets one more try before the answer is shown. */
  function missed(text: string) {
    if (firstTry === null) { setFirstTry(text); setTyped(''); setPhase({ step: 'ask' }); }
    else settle('wrong', text);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!card || !typed.trim()) return;
    const v = checkAnswer(typed, card.answer, card.alternatives, card.question);
    if (v.kind === 'correct') settle('right', typed.trim());
    else if (v.kind === 'close') setPhase({ step: 'confirm', suggestion: v.suggestion, typed: typed.trim() });
    else missed(typed.trim());
  }

  function next() {
    setIndex((i) => i + 1); setPhase({ step: 'ask' }); setTyped(''); setShowChoices(false); setHinted(false); setFirstTry(null);
  }

  function save(ids: string[]) {
    const fresh = ids.filter((id) => !mine.has(id) && !saved.includes(id));
    if (!fresh.length) return;
    setSaved((s) => [...s, ...fresh]);
    Promise.all(fresh.map((id) => store.pickCard(id))).then(data.reload).catch(report);
  }
  const canSave = store.mode === 'cloud';
  const saveButton = (c: Card) => !canSave ? null : mine.has(c.id) || saved.includes(c.id)
    ? <span className="savednote">In your reviews</span>
    : <button className="link" type="button" onClick={() => save([c.id])}>Save to my reviews</button>;

  if (!round) {
    return (
      <main className="stack">
        <GameDoor mayStart />
        <section className="panel">
          <h2>Play a round</h2>
          <p>Random questions from the built-in library. Choose what you want to be asked, or leave everything unselected for a mix.</p>
          <fieldset className="picks">
            <legend>Subjects</legend>
            {SUBJECTS.filter((s) => !counts || perSubject.has(s.id)).map((s) => (
              <button key={s.id} type="button" className="pick" aria-pressed={subjects.includes(s.id)} onClick={() => setSubjects(toggle(subjects, s.id))}>
                {s.name}{perSubject.has(s.id) && <small>{perSubject.get(s.id)}</small>}
              </button>
            ))}
          </fieldset>
          <fieldset className="picks">
            <legend>Difficulty</legend>
            {DIFFICULTIES.map((d) => (
              <button key={d.id} type="button" className="pick" aria-pressed={levels.includes(d.id)} onClick={() => setLevels(toggle(levels, d.id))}>{d.name}</button>
            ))}
          </fieldset>
          <fieldset className="picks">
            <legend>Questions</legend>
            {[5, 10, 20].map((n) => (
              <button key={n} type="button" className="pick" aria-pressed={size === n} onClick={() => setSize(n)}>{n}</button>
            ))}
          </fieldset>
          <fieldset className="picks">
            <legend>Timer</legend>
            {TIMERS.map((t) => (
              <button key={t.id} type="button" className="pick" aria-pressed={timer === t.id} onClick={() => chooseTimer(t.id)}>{t.name}</button>
            ))}
            <p className="msg plain">{timer === 'off' ? 'Take as long as you like.' : `About ${timer === 'fast' ? 15 : 25} seconds a question, more for long ones. An answer after time runs out does not count.`}</p>
          </fieldset>
          <div className="row">
            <button className="btn primary" type="button" disabled={busy || (counts !== null && available === 0)} onClick={() => void start()}>Start</button>
            {counts !== null && <p className="msg plain" role="status">{available === 0 ? 'No questions match that choice.' : `${available.toLocaleString()} ${available === 1 ? 'question' : 'questions'} to draw from`}</p>}
          </div>
          {history.length > 0 && (
            <section className="stack tight" aria-label="Past rounds">
              <h3>Past rounds</h3>
              {history.slice(0, 10).map((r) => (
                <div className="item" key={r.id}>
                  <p className="q">{r.answered < r.questions ? `Stopped after ${r.answered} of ${r.questions}` : `${percentOf(r)}% · ${r.correct} of ${r.questions} right`}</p>
                  <div className="meta">
                    <span>{whenOf(r.created_at)}</span>
                    <span>{r.subjects.length ? r.subjects.map(subjectName).join(', ') : 'All subjects'}</span>
                    {r.timer !== 'off' && <span>{r.timer} timer</span>}
                    {r.replay_of && <span>replay</span>}
                    <button className="link" type="button" disabled={busy} onClick={() => void start(r)}>Play these again</button>
                  </div>
                </div>
              ))}
            </section>
          )}
        </section>
      </main>
    );
  }

  if (!card) {
    const right = results.filter((r) => r.result === 'right').length;
    const helped = results.filter((r) => r.result === 'right' && r.helped).length;
    const percent = round.length ? Math.round((right / round.length) * 100) : 0;
    const wrong = round.map((c, i) => ({ card: c, given: results[i]?.given ?? '', timedOut: results[i]?.timedOut ?? false })).filter((_, i) => results[i]?.result === 'wrong');
    const unsaved = wrong.map((m) => m.card).filter((c) => !mine.has(c.id) && !saved.includes(c.id));
    return (
      <main className="stack">
        <section className="qcard">
          <div className="done">
            <h2>{round.length ? `${percent}% · ${right} of ${round.length} right` : 'No questions matched'}</h2>
            {timer !== 'off' && round.length > 0 && <p>{timer === 'fast' ? 'Fast' : 'Relaxed'} timer.</p>}
            {round.length > 0 && wrong.length === 0 && helped === 0 && <p>A perfect round.</p>}
            {helped > 0 && <p>{helped} of those with a hint or a second try.</p>}
            {before && <p>Last time on these questions: {before.percent}%. {before.better || before.worse ? `Better on ${before.better}, worse on ${before.worse}.` : 'The same questions right and wrong.'}</p>}
            {wrong.length > 0 && canSave && <p>Save the ones you missed and they will come back in your reviews until they stick.</p>}
            <div className="row">
              <button className="btn primary" type="button" disabled={busy} onClick={() => void start()}>New round</button>
              {recording && <button className="btn quiet" type="button" disabled={busy} onClick={() => { const r = history.find((h) => h.id === recording.id); if (r) void start(r); }}>Same questions again</button>}
              {canSave && unsaved.length > 0 && <button className="btn quiet" type="button" onClick={() => save(unsaved.map((c) => c.id))}>Save all {unsaved.length} missed</button>}
              <button className="btn quiet" type="button" onClick={() => setRound(null)}>Change subjects</button>
            </div>
          </div>
        </section>
        {wrong.length > 0 && (
          <section className="stack tight" aria-label="Questions you missed">
            <p className="notice">What you got wrong</p>
            {wrong.map(({ card: c, given, timedOut }) => {
              const src = resolveImage(c.image);
              return (
                <div className="item" key={c.id}>
                  {src && <img className="thumb" src={src} alt="Picture for this question" />}
                  <p className="q"><MathText text={c.question} /></p>
                  <p className="a">{timedOut ? <>Out of time{given && <>, with <s>{given}</s> typed</>}</> : given ? <>You answered <s>{given}</s></> : 'You passed'}</p>
                  <p className="a correct">Answer: <MathText text={c.answer} /></p>
                  <div className="meta">{saveButton(c)}</div>
                </div>
              );
            })}
          </section>
        )}
      </main>
    );
  }

  return (
    <main className="qcard" aria-live="polite">
      <div className="chiprow">
        <SubjectChips card={card} />
        <span className="count">{index + 1} / {round.length}</span>
      </div>
      {clock && (
        <div className={`clock${running && left < 5000 ? ' low' : ''}`}>
          <div className="bar" role="timer" aria-label={`${Math.ceil(left / 1000)} seconds left`}><span style={{ width: `${(left / clock.total) * 100}%` }} /></div>
          <b aria-hidden="true">{Math.ceil(left / 1000)}</b>
        </div>
      )}
      <QuestionText card={card} />

      {phase.step === 'ask' && (
        <>
          {firstTry !== null && <p className="typed"><b>Not quite, try once more.</b> You answered <s>{firstTry}</s>.</p>}
          {hinted && <p className="hintline" aria-label="Hint: the first letter of each word">{hintFor(plainMath(card.answer))}</p>}
          <form className="answerform" onSubmit={submit} autoComplete="off">
            <input type="text" aria-label="Your answer" placeholder="Type your answer" value={typed} autoFocus autoCapitalize="off" autoCorrect="off" spellCheck={false} onFocus={snapCardToTop} onChange={(e) => setTyped(e.target.value)} />
            <div className="row">
              <button className="btn primary" type="submit" disabled={!typed.trim()}>Check</button>
              {!hinted && <button className="btn quiet" type="button" onClick={() => setHinted(true)}>Hint</button>}
              {choices.length > 0 && !showChoices && <button className="btn quiet" type="button" onClick={() => setShowChoices(true)}>Show choices</button>}
              <button className="btn quiet" type="button" onClick={() => settle('wrong', '')}>I don't know</button>
            </div>
          </form>
          {showChoices && (
            <div className="choices">
              {choices.map((c) => <button key={c} className="btn quiet" type="button" onClick={() => settle(c === card.answer ? 'right' : 'wrong', c)}><MathText text={c} /></button>)}
            </div>
          )}
        </>
      )}

      {phase.step === 'confirm' && (
        <>
          <p className="verdict close">Did you mean {phase.suggestion}?</p>
          <p className="typed">You typed "{phase.typed}".</p>
          <div className="row">
            <button className="btn primary" type="button" autoFocus onClick={() => settle('right', phase.typed)}>Yes, that's it</button>
            <button className="btn quiet" type="button" onClick={() => missed(phase.typed)}>No</button>
          </div>
        </>
      )}

      {phase.step === 'answered' && (
        <>
          <p className={`verdict ${phase.result === 'right' ? 'ok' : 'no'}`}>{phase.result === 'right' ? 'Correct' : phase.timedOut ? 'Out of time' : phase.typed ? 'Not quite' : 'Here is the answer'}</p>
          {phase.result === 'wrong' && phase.typed && <p className="typed">{phase.timedOut ? 'You had typed' : 'You answered'} <s>{phase.typed}</s>.</p>}
          <div className="answer">
            <p className="a"><MathText text={card.answer} /></p>
            {card.note && <p className="hook"><MathText text={card.note} /></p>}
          </div>
          <div className="row">
            <button className="btn primary" type="button" autoFocus onClick={next}>{index + 1 < round.length ? 'Next question' : 'See score'}</button>
            {saveButton(card)}
          </div>
        </>
      )}
    </main>
  );
}
