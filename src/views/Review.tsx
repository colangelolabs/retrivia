import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { AppData } from '../App';
import { QuestionText, SubjectChips, snapCardToTop } from '../components/Question';
import { checkAnswer } from '../lib/match';
import { DAY, GRADE_NAMES, STAGES, dayKey, formatInterval, newProgress, schedule, stageOf, startOfDay, type Grade } from '../lib/srs';
import { store } from '../lib/store';
import type { Card } from '../lib/types';
import { MathText } from '../components/MathText';

interface Props { data: AppData; queue: Card[]; waitingNew: number; now: number }

// Typed mode: ask -> (confirm a near miss) -> right or wrong. Self-graded mode: ask -> revealed.
type Phase =
  | { step: 'ask' }
  | { step: 'confirm'; suggestion: string; typed: string }
  | { step: 'right'; note: string }
  | { step: 'wrong'; typed: string }
  | { step: 'revealed' };

const MODE_KEY = 'retrivia.typed-answers';
function loadTypedMode(): boolean {
  try { return localStorage.getItem(MODE_KEY) !== 'off'; } catch { return true; }
}

export default function Review({ data, queue, waitingNew, now }: Props) {
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>({ step: 'ask' });
  const [typed, setTyped] = useState('');
  const [typedMode, setTypedMode] = useState(loadTypedMode);
  // Stay on the card being answered even if the queue reorders underneath it.
  const card = queue.find((c) => c.id === currentId) ?? queue[0] ?? null;

  useEffect(() => {
    if (card && card.id !== currentId) { setCurrentId(card.id); setPhase({ step: 'ask' }); setTyped(''); }
  }, [card, currentId]);

  const grade = useCallback((g: Grade) => {
    if (!card) return;
    const t = Date.now();
    const next = schedule(data.progress[card.id] ?? newProgress(card.id, t), g, t);
    data.setProgress(next);
    data.bumpDay(dayKey(t));
    setCurrentId(null);
    setPhase({ step: 'ask' });
    setTyped('');
    store.saveProgress(next).then(() => store.recordReview(dayKey(t))).catch(data.report);
  }, [card, data]);

  // Keyboard shortcuts for self-graded mode. Typed mode relies on the form and focused buttons.
  useEffect(() => {
    if (typedMode) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || !card) return;
      if (phase.step === 'ask' && e.key === ' ' && tag !== 'BUTTON' && tag !== 'A') { e.preventDefault(); setPhase({ step: 'revealed' }); }
      else if (phase.step === 'revealed' && ['1', '2', '3', '4'].includes(e.key)) grade((Number(e.key) - 1) as Grade);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [card, phase, grade, typedMode]);

  function switchMode() {
    const next = !typedMode;
    setTypedMode(next);
    setPhase({ step: 'ask' });
    setTyped('');
    try { localStorage.setItem(MODE_KEY, next ? 'on' : 'off'); } catch { /* the choice just will not be remembered */ }
  }

  if (!card) {
    const upcoming = data.cards.map((c) => data.progress[c.id]?.due).filter((d): d is number => d !== undefined && d > now).sort((a, b) => a - b)[0];
    let when = '';
    if (upcoming !== undefined) {
      const mins = Math.round((upcoming - now) / 60_000);
      const daysAway = Math.round((startOfDay(upcoming) - startOfDay(now)) / DAY);
      when = mins < 60 ? `in about ${Math.max(1, mins)} min` : daysAway === 0 ? 'later today' : daysAway === 1 ? 'tomorrow' : `in ${daysAway} days`;
    }
    return (
      <main className="qcard">
        <div className="done">
          <h2>{data.cards.length ? 'Nothing to review right now' : 'No cards yet'}</h2>
          {data.cards.length === 0 && <p>Add the questions you want to remember and they will show up here when they are due.</p>}
          {when && <p>Your next card comes back {when}.</p>}
          {waitingNew > 0 && <p>{waitingNew} new {waitingNew === 1 ? 'card is' : 'cards are'} waiting for tomorrow, so each day stays manageable.</p>}
          <div className="row"><a className="btn primary" href="#play">Play a round</a><a className="btn quiet" href="#add">Add a question</a></div>
        </div>
      </main>
    );
  }

  const p = data.progress[card.id];
  const deck = data.decks.find((d) => d.id === card.deck_id);
  const stage = stageOf(p);
  const nextIn = (g: Grade) => formatInterval(schedule(p ?? newProgress(card.id, now), g, now), now);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!card || !typed.trim()) return;
    const v = checkAnswer(typed, card.answer, card.alternatives, card.question);
    if (v.kind === 'correct') {
      const note = v.via === 'exact' ? '' : v.via === 'alternative' ? 'Accepted as another answer for this card.' : `Accepted: "${typed.trim()}" is another name for ${v.matched}.`;
      setPhase({ step: 'right', note });
    } else if (v.kind === 'close') setPhase({ step: 'confirm', suggestion: v.suggestion, typed: typed.trim() });
    else setPhase({ step: 'wrong', typed: typed.trim() });
  }

  const answerBlock = (
    <div className="answer">
      <p className="a"><MathText text={card.answer} /></p>
      {card.note && <p className="hook"><MathText text={card.note} /></p>}
      <div className="ladder" role="img" aria-label={`Review spacing: ${STAGES[stage]}`}>
        {STAGES.map((s, i) => <i key={s} className={i < stage ? 'on' : i === stage ? 'now' : ''} />)}
      </div>
      <span className="ladderlabel">Spacing so far: {STAGES[stage].toLowerCase()}</span>
    </div>
  );

  return (
    <main className="qcard" aria-live="polite">
      <div className="chiprow">
        <SubjectChips card={card} />
        {!p && <span className="chip plain">New</span>}
        {deck && <span className="count">{deck.title}</span>}
      </div>
      <QuestionText card={card} />

      {typedMode && phase.step === 'ask' && (
        <form className="answerform" onSubmit={submit} autoComplete="off">
          <input type="text" aria-label="Your answer" placeholder="Type your answer" value={typed} autoFocus autoCapitalize="off" autoCorrect="off" spellCheck={false} onFocus={snapCardToTop} onChange={(e) => setTyped(e.target.value)} />
          <div className="row">
            <button className="btn primary" type="submit" disabled={!typed.trim()}>Check</button>
            <button className="btn quiet" type="button" onClick={() => setPhase({ step: 'wrong', typed: '' })}>I don't know</button>
          </div>
        </form>
      )}

      {phase.step === 'confirm' && (
        <>
          <p className="verdict close">Did you mean {phase.suggestion}?</p>
          <p className="typed">You typed "{phase.typed}".</p>
          <div className="row">
            <button className="btn primary" type="button" autoFocus onClick={() => setPhase({ step: 'right', note: `Close enough. You typed "${phase.typed}".` })}>Yes, that's it</button>
            <button className="btn quiet" type="button" onClick={() => setPhase({ step: 'wrong', typed: phase.typed })}>No</button>
          </div>
        </>
      )}

      {phase.step === 'right' && (
        <>
          <p className="verdict ok">Correct</p>
          {phase.note && <p className="typed"><MathText text={phase.note} /></p>}
          {answerBlock}
          <div className="grades three">
            {([1, 2, 3] as Grade[]).map((g) => (
              <button key={g} className={`grade g${g}`} type="button" autoFocus={g === 2} onClick={() => grade(g)}>
                <span>{GRADE_NAMES[g]}</span><small>{nextIn(g)}</small>
              </button>
            ))}
          </div>
          <p className="hint">How hard was it to recall? Enter picks "Got it".</p>
        </>
      )}

      {phase.step === 'wrong' && (
        <>
          <p className="verdict no">{phase.typed ? 'Not quite' : 'Here is the answer'}</p>
          {phase.typed && <p className="typed">You typed <s>{phase.typed}</s>.</p>}
          {answerBlock}
          <div className="row">
            <button className="btn primary" type="button" autoFocus onClick={() => grade(0)}>Continue ({nextIn(0)})</button>
            {phase.typed && <button className="btn quiet" type="button" onClick={() => setPhase({ step: 'right', note: 'Marked right by you.' })}>I was right</button>}
          </div>
        </>
      )}

      {!typedMode && phase.step === 'ask' && (
        <>
          <button className="btn primary" type="button" onClick={() => setPhase({ step: 'revealed' })}>Show answer</button>
          <p className="hint">Say the answer to yourself first. Space shows it.</p>
        </>
      )}

      {phase.step === 'revealed' && (
        <>
          {answerBlock}
          <div className="grades">
            {GRADE_NAMES.map((name, g) => (
              <button key={name} className={`grade g${g}`} type="button" onClick={() => grade(g as Grade)}>
                <span>{name}</span><small>{nextIn(g as Grade)}</small>
              </button>
            ))}
          </div>
          <p className="hint">The time under each button is when you will see this card again. Keys 1 to 4 work too.</p>
        </>
      )}

      <button className="link modeswitch" type="button" onClick={switchMode}>
        {typedMode ? 'Switch to grading yourself' : 'Switch to typing answers'}
      </button>
    </main>
  );
}
