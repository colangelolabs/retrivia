import { useEffect, useState, type FormEvent } from 'react';
import type { AppData } from '../App';
import { sameWording } from '../lib/match';
import { store } from '../lib/store';
import { DIFFICULTIES, SUBJECTS, subjectName } from '../lib/subjects';
import type { SimilarCard } from '../lib/types';

const NEW = '__new__';

/** A subject and difficulty picker shared by the add and edit forms. */
export function SubjectFields({ idPrefix, subject, difficulty, onSubject, onDifficulty }: { idPrefix: string; subject: string; difficulty: number; onSubject: (s: string) => void; onDifficulty: (d: number) => void }) {
  return (
    <div className="pair">
      <label htmlFor={`${idPrefix}Subject`}>Subject
        <select id={`${idPrefix}Subject`} value={subject} onChange={(e) => onSubject(e.target.value)}>
          {SUBJECTS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </label>
      <label htmlFor={`${idPrefix}Difficulty`}>Difficulty
        <select id={`${idPrefix}Difficulty`} value={difficulty} onChange={(e) => onDifficulty(Number(e.target.value))}>
          {DIFFICULTIES.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      </label>
    </div>
  );
}

/** One alternative per line; at most 10, each up to 60 characters. */
export function parseAlternatives(text: string): string[] {
  return [...new Set(text.split('\n').map((s) => s.trim().slice(0, 60)).filter(Boolean))].slice(0, 10);
}

/** The way into sending a question in for the shared bank, and for a reviewer into checking what was sent. */
function ForEveryone() {
  const [waiting, setWaiting] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    store.canReview().then(async (may) => {
      const n = may ? (await store.waitingQuestions()).length : null;
      if (live) setWaiting(n);
    // The link to check is extra: if the count cannot be read, the Add tab carries on without it.
    }).catch(() => {});
    return () => { live = false; };
  }, []);
  return (
    <section className="panel">
      <h2>Questions for everyone</h2>
      <p>Send in a question for Retrivia’s shared questions. Each one is checked before it is added.</p>
      <div className="row">
        <a className="btn quiet" href="#send">Send one in</a>
        {waiting !== null && <a className="btn quiet" href="#check">Check what was sent ({waiting})</a>}
      </div>
    </section>
  );
}

export default function Add({ data }: { data: AppData }) {
  const owned = data.decks.filter((d) => d.owned);
  const [deckId, setDeckId] = useState(owned[0]?.id ?? NEW);
  const [deckTitle, setDeckTitle] = useState('');
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [note, setNote] = useState('');
  const [alts, setAlts] = useState('');
  const [subject, setSubject] = useState('general');
  const [difficulty, setDifficulty] = useState(2);
  const [similar, setSimilar] = useState<SimilarCard[]>([]);
  const [different, setDifferent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const picked = owned.some((d) => d.id === deckId) ? deckId : NEW;

  // Look for existing questions worded like this one, a moment after typing stops.
  const { report } = data;
  useEffect(() => {
    const q = question.trim();
    setDifferent(false);
    if (q.length < 12) { setSimilar([]); return; }
    let live = true;
    const t = window.setTimeout(() => {
      store.similarCards(q).then((s) => { if (live) setSimilar(s); }).catch(report);
    }, 400);
    return () => { live = false; window.clearTimeout(t); };
  }, [question, report]);

  const mine = new Set(data.cards.map((c) => c.id));
  // Similar wording is only a hint ("capital of Austria" resembles "capital of Australia"), so a
  // copy is refused only when the wording is the same once case, punctuation and articles are ignored.
  const exact = similar.some((s) => sameWording(s.question, question));
  const blocked = similar.length > 0 && (exact || !different);

  async function useExisting(s: SimilarCard) {
    setBusy(true);
    setMsg('');
    try {
      await store.pickCard(s.id);
      setQuestion(''); setAnswer(''); setNote(''); setAlts(''); setSimilar([]);
      setMsg('Added the existing question to your reviews.');
      await data.reload();
    } catch (err) {
      data.report(err);
    } finally {
      setBusy(false);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!question.trim() || !answer.trim() || busy || blocked) return;
    setBusy(true);
    setMsg('');
    try {
      let target = picked;
      if (target === NEW) {
        const deck = await store.createDeck(deckTitle.trim() || 'My trivia', '', false);
        target = deck.id;
        setDeckId(deck.id);
        setDeckTitle('');
      }
      await store.addCard(target, { question: question.trim(), answer: answer.trim(), note: note.trim(), alternatives: parseAlternatives(alts), subject, difficulty });
      setQuestion(''); setAnswer(''); setNote(''); setAlts('');
      setMsg('Saved. It is ready to review.');
      await data.reload();
    } catch (err) {
      data.report(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main>
      <form className="panel" onSubmit={submit} autoComplete="off">
        <h2>Add a question</h2>
        <p>One fact per card. Keep the ones you missed or liked, not everything.</p>
        <label htmlFor="fDeck">Deck
          <select id="fDeck" value={picked} onChange={(e) => setDeckId(e.target.value)}>
            {owned.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}
            <option value={NEW}>New deck…</option>
          </select>
        </label>
        {picked === NEW && (
          <label htmlFor="fDeckTitle">New deck name
            <input type="text" id="fDeckTitle" value={deckTitle} maxLength={80} placeholder="My trivia" onChange={(e) => setDeckTitle(e.target.value)} />
          </label>
        )}
        <label htmlFor="fQ">Question
          <textarea id="fQ" required maxLength={500} value={question} placeholder="Which country has the most time zones?" onChange={(e) => setQuestion(e.target.value)} />
        </label>
        {similar.length > 0 && (
          <div className="similar" role="status">
            <p>{exact ? 'This question already exists. Use it instead of adding a copy.' : 'Is it one of these? Use an existing question if it is the same.'}</p>
            {similar.map((s) => (
              <div className="item nested" key={s.id}>
                <p className="q">{s.question}</p>
                <p className="a">{s.answer}</p>
                <div className="meta">
                  <span>{subjectName(s.subject)}</span>
                  <span>{s.deck_title}</span>
                  {mine.has(s.id)
                    ? <span>already in your cards</span>
                    : <button className="link" type="button" disabled={busy} onClick={() => void useExisting(s)}>Use this one</button>}
                </div>
              </div>
            ))}
            {!exact && (
              <label className="check" htmlFor="fDifferent">
                <input type="checkbox" id="fDifferent" checked={different} onChange={(e) => setDifferent(e.target.checked)} />
                Mine is a different question
              </label>
            )}
          </div>
        )}
        <label htmlFor="fA">Answer
          <input type="text" id="fA" required maxLength={300} value={answer} placeholder="France" onChange={(e) => setAnswer(e.target.value)} />
        </label>
        <label htmlFor="fAlt">Also accept <em>(optional, one per line: other names or spellings that count as right)</em>
          <textarea id="fAlt" className="short" value={alts} placeholder={'French Republic\nRépublique française'} onChange={(e) => setAlts(e.target.value)} />
        </label>
        <p>Typos, capitals and common shorthands like USA or JFK are accepted automatically.</p>
        <label htmlFor="fN">Hook <em>(optional: why it's true, or what it connects to)</em>
          <input type="text" id="fN" maxLength={500} value={note} placeholder="12 zones, because of its overseas territories" onChange={(e) => setNote(e.target.value)} />
        </label>
        <SubjectFields idPrefix="f" subject={subject} difficulty={difficulty} onSubject={setSubject} onDifficulty={setDifficulty} />
        <div className="row">
          <button className="btn primary" type="submit" disabled={busy || blocked}>Save card</button>
          {msg && <p className="msg" role="status">{msg}</p>}
        </div>
      </form>
      <ForEveryone />
    </main>
  );
}
