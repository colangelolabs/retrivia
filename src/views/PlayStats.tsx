import { useEffect, useState } from 'react';
import { bySubject, ENOUGH_ANSWERS, focusSubjects } from '../lib/playStats';
import { store } from '../lib/store';
import { subjectName } from '../lib/subjects';
import type { PlayStat } from '../lib/types';

/** Lifetime results from Play rounds: totals, a score per subject, and which subjects to practise. */
export default function PlayStats({ report }: { report: (e: unknown) => void }) {
  const [stats, setStats] = useState<PlayStat[] | null>(null);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => { store.playStats().then(setStats).catch(report); }, [report]);
  if (!stats) return null;

  const scores = bySubject(stats);
  const answered = scores.reduce((n, s) => n + s.answered, 0);
  const correct = scores.reduce((n, s) => n + s.correct, 0);
  const focus = focusSubjects(scores);

  function clear() {
    store.clearPlayHistory().then(() => { setStats([]); setConfirming(false); }).catch(report);
  }

  return (
    <section className="panel">
      <h2>Play statistics</h2>
      {answered === 0 ? (
        <p>Nothing yet. <a href="#play">Play a round</a> and your results by subject will build up here.</p>
      ) : (
        <>
          <p>{answered.toLocaleString()} questions answered in Play · {Math.round((correct / answered) * 100)}% right</p>
          {focus.length > 0
            ? <p><b>Worth practising:</b> {focus.map((s) => `${subjectName(s.subject)} (${s.percent}%)`).join(', ')}.</p>
            : <p className="notice">A subject is suggested for practice once it has {ENOUGH_ANSWERS} answers and a score under 80%.</p>}
          <ul className="board">
            {scores.map((s) => (
              <li key={s.subject}>
                <span className="name">{subjectName(s.subject)}</span>
                <span className="meter" aria-hidden="true"><span style={{ width: `${s.percent}%` }} /></span>
                <span className="n">{s.percent}%</span>
                <span className="n faint">{s.correct}/{s.answered}</span>
              </li>
            ))}
          </ul>
          <div className="row">
            {confirming ? (
              <>
                <button className="btn danger" type="button" onClick={clear}>Delete all play history</button>
                <button className="btn quiet" type="button" onClick={() => setConfirming(false)}>Keep it</button>
              </>
            ) : (
              <button className="link danger" type="button" onClick={() => setConfirming(true)}>Clear play history</button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
