import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { AppData } from '../App';
import { QuestionText, SubjectChips, snapCardToTop } from '../components/Question';
import { resolveImage } from '../lib/images';
import { checkAnswer } from '../lib/match';
import { store } from '../lib/store';
import { DIFFICULTIES, SUBJECTS } from '../lib/subjects';
import type { BankCount, Card } from '../lib/types';

type Result = 'right' | 'wrong';
/** What happened on one question: the verdict and what the player answered ('' when they passed). */
interface Outcome { result: Result; given: string; helped: boolean }
type Phase =
  | { step: 'ask' }
  | { step: 'confirm'; suggestion: string; typed: string }
  | { step: 'answered'; result: Result; typed: string };

/** The shape of an answer: first letter of each word, the rest blanked. Numbers show only their length. */
export function hintFor(answer: string): string {
  return answer.split(' ').map((w) => (/^\d/.test(w) ? w.replace(/[\p{L}\p{N}]/gu, '_') : w.slice(0, 1) + w.slice(1).replace(/[\p{L}\p{N}]/gu, '_'))).join('  ');
}

const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
const shuffled = <T,>(list: T[]) => list.map((v) => [Math.random(), v] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]);

/** A quick round of random questions from every public deck, filtered by subject and difficulty. */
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
  /** The first wrong answer on this question, once the one retry has been used. */
  const [firstTry, setFirstTry] = useState<string | null>(null);
  const [saved, setSaved] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const { report } = data;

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

  async function start() {
    setBusy(true);
    try {
      const cards = await store.sampleCards(subjects, levels, size);
      setRound(cards); setIndex(0); setResults([]); setPhase({ step: 'ask' }); setTyped(''); setShowChoices(false); setHinted(false); setFirstTry(null);
    } catch (e) { report(e); } finally { setBusy(false); }
  }

  function settle(result: Result, text: string) {
    setPhase({ step: 'answered', result, typed: text });
    setResults((r) => [...r, { result, given: text, helped: hinted || firstTry !== null }]);
  }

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
      <main className="panel">
        <h2>Play a round</h2>
        <p>Random questions from every public deck. Choose what you want to be asked, or leave everything unselected for a mix.</p>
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
        <div className="row">
          <button className="btn primary" type="button" disabled={busy || (counts !== null && available === 0)} onClick={() => void start()}>Start</button>
          {counts !== null && <p className="msg plain" role="status">{available === 0 ? 'No questions match that choice.' : `${available.toLocaleString()} ${available === 1 ? 'question' : 'questions'} to draw from`}</p>}
        </div>
      </main>
    );
  }

  if (!card) {
    const right = results.filter((r) => r.result === 'right').length;
    const helped = results.filter((r) => r.result === 'right' && r.helped).length;
    const percent = round.length ? Math.round((right / round.length) * 100) : 0;
    const wrong = round.map((c, i) => ({ card: c, given: results[i]?.given ?? '' })).filter((_, i) => results[i]?.result === 'wrong');
    const unsaved = wrong.map((m) => m.card).filter((c) => !mine.has(c.id) && !saved.includes(c.id));
    return (
      <main className="stack">
        <section className="qcard">
          <div className="done">
            <h2>{round.length ? `${percent}% · ${right} of ${round.length} right` : 'No questions matched'}</h2>
            {round.length > 0 && wrong.length === 0 && helped === 0 && <p>A perfect round.</p>}
            {helped > 0 && <p>{helped} of those with a hint or a second try.</p>}
            {wrong.length > 0 && canSave && <p>Save the ones you missed and they will come back in your reviews until they stick.</p>}
            <div className="row">
              <button className="btn primary" type="button" disabled={busy} onClick={() => void start()}>Play again</button>
              {canSave && unsaved.length > 0 && <button className="btn quiet" type="button" onClick={() => save(unsaved.map((c) => c.id))}>Save all {unsaved.length} missed</button>}
              <button className="btn quiet" type="button" onClick={() => setRound(null)}>Change subjects</button>
            </div>
          </div>
        </section>
        {wrong.length > 0 && (
          <section className="stack tight" aria-label="Questions you missed">
            <p className="notice">What you got wrong</p>
            {wrong.map(({ card: c, given }) => {
              const src = resolveImage(c.image);
              return (
                <div className="item" key={c.id}>
                  {src && <img className="thumb" src={src} alt="Picture for this question" />}
                  <p className="q">{c.question}</p>
                  <p className="a">{given ? <>You answered <s>{given}</s></> : 'You passed'}</p>
                  <p className="a correct">Answer: {c.answer}</p>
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
      <QuestionText card={card} />

      {phase.step === 'ask' && (
        <>
          {firstTry !== null && <p className="typed"><b>Not quite, try once more.</b> You answered <s>{firstTry}</s>.</p>}
          {hinted && <p className="hintline" aria-label="Hint: the first letter of each word">{hintFor(card.answer)}</p>}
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
              {choices.map((c) => <button key={c} className="btn quiet" type="button" onClick={() => settle(c === card.answer ? 'right' : 'wrong', c)}>{c}</button>)}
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
          <p className={`verdict ${phase.result === 'right' ? 'ok' : 'no'}`}>{phase.result === 'right' ? 'Correct' : phase.typed ? 'Not quite' : 'Here is the answer'}</p>
          {phase.result === 'wrong' && phase.typed && <p className="typed">You answered <s>{phase.typed}</s>.</p>}
          <div className="answer">
            <p className="a">{card.answer}</p>
            {card.note && <p className="hook">{card.note}</p>}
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
