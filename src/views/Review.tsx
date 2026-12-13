import { useCallback, useEffect, useState } from 'react';
import type { AppData } from '../App';
import { DAY, GRADE_NAMES, STAGES, dayKey, formatInterval, newProgress, schedule, stageOf, startOfDay, type Grade } from '../lib/srs';
import { store } from '../lib/store';
import type { Card } from '../lib/types';

interface Props { data: AppData; queue: Card[]; waitingNew: number; now: number }

export default function Review({ data, queue, waitingNew, now }: Props) {
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  // Stay on the card being answered even if the queue reorders underneath it.
  const card = queue.find((c) => c.id === currentId) ?? queue[0] ?? null;

  useEffect(() => {
    if (card && card.id !== currentId) { setCurrentId(card.id); setRevealed(false); }
  }, [card, currentId]);

  const grade = useCallback((g: Grade) => {
    if (!card) return;
    const t = Date.now();
    const next = schedule(data.progress[card.id] ?? newProgress(card.id, t), g, t);
    data.setProgress(next);
    data.bumpDay(dayKey(t));
    setCurrentId(null);
    setRevealed(false);
    store.saveProgress(next).then(() => store.recordReview(dayKey(t))).catch(data.report);
  }, [card, data]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || !card) return;
      if (!revealed && e.key === ' ' && tag !== 'BUTTON' && tag !== 'A') { e.preventDefault(); setRevealed(true); }
      else if (revealed && ['1', '2', '3', '4'].includes(e.key)) grade((Number(e.key) - 1) as Grade);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [card, revealed, grade]);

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
          <a className="btn primary" href="#add">Add a question</a>
        </div>
      </main>
    );
  }

  const p = data.progress[card.id];
  const deck = data.decks.find((d) => d.id === card.deck_id);
  const stage = stageOf(p);
  return (
    <main className="qcard" aria-live="polite">
      <div className="chiprow">
        {deck && <span className="chip">{deck.title}</span>}
        {!p && <span className="chip plain">New</span>}
      </div>
      <p className="question">{card.question}</p>
      {!revealed ? (
        <>
          <button className="btn primary" type="button" onClick={() => setRevealed(true)}>Show answer</button>
          <p className="hint">Say the answer to yourself first. Space shows it.</p>
        </>
      ) : (
        <>
          <div className="answer">
            <p className="a">{card.answer}</p>
            {card.note && <p className="hook">{card.note}</p>}
            <div className="ladder" role="img" aria-label={`Review spacing: ${STAGES[stage]}`}>
              {STAGES.map((s, i) => <i key={s} className={i < stage ? 'on' : i === stage ? 'now' : ''} />)}
            </div>
            <span className="ladderlabel">Spacing so far: {STAGES[stage].toLowerCase()}</span>
          </div>
          <div className="grades">
            {GRADE_NAMES.map((name, g) => (
              <button key={name} className={`grade g${g}`} type="button" onClick={() => grade(g as Grade)}>
                <span>{name}</span>
                <small>{formatInterval(schedule(p ?? newProgress(card.id, now), g as Grade, now), now)}</small>
              </button>
            ))}
          </div>
          <p className="hint">The time under each button is when you will see this card again. Keys 1 to 4 work too.</p>
        </>
      )}
    </main>
  );
}
