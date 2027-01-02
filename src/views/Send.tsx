import { useEffect, useState, type FormEvent } from 'react';
import type { AppData } from '../App';
import { store } from '../lib/store';
import type { Submission } from '../lib/types';
import { parseAlternatives, SubjectFields } from './Add';

/** What the questions in the shared bank must be, shown to whoever sends one and whoever checks it. */
export const FAMILY_RULE = 'Retrivia is a family game: nothing negative about children, and nothing about adult films or the people in them.';

const STATUS: Record<Submission['status'], string> = { waiting: 'Waiting to be checked', approved: 'Added', declined: 'Not used' };

export default function Send({ data }: { data: AppData }) {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [alts, setAlts] = useState('');
  const [subject, setSubject] = useState('general');
  const [difficulty, setDifficulty] = useState(2);
  const [mine, setMine] = useState<Submission[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [sends, setSends] = useState(0);

  const { report } = data;
  useEffect(() => {
    let live = true;
    store.sentQuestions().then((s) => { if (live) setMine(s); }).catch(report);
    return () => { live = false; };
  }, [sends, report]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!question.trim() || !answer.trim() || busy) return;
    setBusy(true);
    setMsg('');
    try {
      await store.sendQuestion({ question: question.trim(), answer: answer.trim(), alternatives: parseAlternatives(alts), subject, difficulty });
      setQuestion(''); setAnswer(''); setAlts('');
      setSends((n) => n + 1);
      setMsg('Sent. Someone will check it.');
    } catch (err) {
      report(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="stack">
      <form className="panel" onSubmit={submit} autoComplete="off">
        <h2>Send in a question</h2>
        <p>If it is approved, it joins Retrivia’s questions for everyone, without your name.</p>
        <p>{FAMILY_RULE}</p>
        <label htmlFor="sQ">Question
          <textarea id="sQ" required maxLength={500} value={question} placeholder="Which country has the most time zones?" onChange={(e) => setQuestion(e.target.value)} />
        </label>
        <label htmlFor="sA">Answer
          <input type="text" id="sA" required maxLength={300} value={answer} placeholder="France" onChange={(e) => setAnswer(e.target.value)} />
        </label>
        <label htmlFor="sAlt">Also accept <em>(optional, one per line)</em>
          <textarea id="sAlt" className="short" value={alts} onChange={(e) => setAlts(e.target.value)} />
        </label>
        <SubjectFields idPrefix="s" subject={subject} difficulty={difficulty} onSubject={setSubject} onDifficulty={setDifficulty} />
        <div className="row">
          <button className="btn primary" type="submit" disabled={busy}>Send it in</button>
          {msg && <p className="msg" role="status">{msg}</p>}
        </div>
      </form>
      {mine.length > 0 && (
        <section className="panel">
          <h2>What you sent</h2>
          {mine.map((s) => (
            <div className="item nested" key={s.id}>
              <p className="q">{s.question}</p>
              <div className="meta"><span>{STATUS[s.status]}</span></div>
            </div>
          ))}
        </section>
      )}
      <a className="btn quiet" href="#add">Back</a>
    </main>
  );
}
