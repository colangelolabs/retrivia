import { useEffect, useState, type FormEvent } from 'react';
import type { AppData } from '../App';
import { store } from '../lib/store';
import { difficultyName, subjectName } from '../lib/subjects';
import type { Submission } from '../lib/types';
import { parseAlternatives, SubjectFields } from './Add';
import { FAMILY_RULE } from './Send';

/** One sent question, opened: the reviewer may fix it before approving it. */
function Opened({ sent, busy, onReview }: { sent: Submission; busy: boolean; onReview: (approve: boolean, fields: Submission) => void }) {
  const [question, setQuestion] = useState(sent.question);
  const [answer, setAnswer] = useState(sent.answer);
  const [alts, setAlts] = useState(sent.alternatives.join('\n'));
  const [subject, setSubject] = useState(sent.subject);
  const [difficulty, setDifficulty] = useState(sent.difficulty);
  const fields = (): Submission => ({ ...sent, question: question.trim(), answer: answer.trim(), alternatives: parseAlternatives(alts), subject, difficulty });

  function approve(e: FormEvent) {
    e.preventDefault();
    if (question.trim() && answer.trim()) onReview(true, fields());
  }

  return (
    <form className="item nested opened" onSubmit={approve} autoComplete="off">
      {sent.from && <div className="meta"><span>From {sent.from}</span></div>}
      <label htmlFor="cQ">Question
        <textarea id="cQ" required maxLength={500} value={question} onChange={(e) => setQuestion(e.target.value)} />
      </label>
      <label htmlFor="cA">Answer
        <input type="text" id="cA" required maxLength={300} value={answer} onChange={(e) => setAnswer(e.target.value)} />
      </label>
      <label htmlFor="cAlt">Also accept <em>(optional, one per line)</em>
        <textarea id="cAlt" className="short" value={alts} onChange={(e) => setAlts(e.target.value)} />
      </label>
      <SubjectFields idPrefix="c" subject={subject} difficulty={difficulty} onSubject={setSubject} onDifficulty={setDifficulty} />
      <div className="row">
        <button className="btn primary" type="submit" disabled={busy}>Add it</button>
        <button className="btn quiet" type="button" disabled={busy} onClick={() => onReview(false, fields())}>Don’t use it</button>
      </div>
    </form>
  );
}

/** Where a reviewer checks what people sent in. A question and its answer show only once it is opened. */
export default function Check({ data }: { data: AppData }) {
  const [waiting, setWaiting] = useState<Submission[] | null>(null);
  const [may, setMay] = useState(true);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [reviews, setReviews] = useState(0);

  const { report, reload } = data;
  useEffect(() => {
    let live = true;
    Promise.all([store.canReview(), store.waitingQuestions()])
      .then(([can, list]) => { if (live) { setMay(can); setWaiting(list); } })
      .catch(report);
    return () => { live = false; };
  }, [reviews, report]);

  async function review(approve: boolean, s: Submission) {
    if (busy) return;
    setBusy(true);
    setMsg('');
    try {
      await store.reviewQuestion(s.id, approve, s);
      setOpen(null);
      setReviews((n) => n + 1);
      setMsg(approve ? 'Added to the shared questions.' : 'Set aside.');
      // In a copy with no accounts the new card is also one of your own.
      if (approve) await reload();
    } catch (err) {
      report(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="stack">
      <section className="panel">
        <h2>Check what was sent</h2>
        {!may ? <p>Only a reviewer can check sent questions.</p> : (
          <>
            <p>Opening one shows its answer, so you will know it if it comes up in a game you play.</p>
            <p>{FAMILY_RULE} Check that the answer is right too.</p>
            {msg && <p className="msg" role="status">{msg}</p>}
            {waiting === null ? <p>Loading…</p> : waiting.length === 0 ? <p>Nothing is waiting.</p> : waiting.map((s, i) => (
              open === s.id ? <Opened key={s.id} sent={s} busy={busy} onReview={(approve, fields) => void review(approve, fields)} /> : (
                <div className="item nested" key={s.id}>
                  <div className="meta">
                    <span>{i + 1}. {subjectName(s.subject)}, {difficultyName(s.difficulty).toLowerCase()}</span>
                    {s.from && <span>from {s.from}</span>}
                    <button className="link" type="button" onClick={() => { setOpen(s.id); setMsg(''); }}>Open it</button>
                  </div>
                </div>
              )
            ))}
          </>
        )}
      </section>
      <a className="btn quiet" href="#add">Back</a>
    </main>
  );
}
