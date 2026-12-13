import { useState, type FormEvent } from 'react';
import type { AppData } from '../App';
import { store } from '../lib/store';

const NEW = '__new__';

export default function Add({ data }: { data: AppData }) {
  const owned = data.decks.filter((d) => d.owned);
  const [deckId, setDeckId] = useState(owned[0]?.id ?? NEW);
  const [deckTitle, setDeckTitle] = useState('');
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const picked = owned.some((d) => d.id === deckId) ? deckId : NEW;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!question.trim() || !answer.trim() || busy) return;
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
      await store.addCard(target, question.trim(), answer.trim(), note.trim());
      setQuestion(''); setAnswer(''); setNote('');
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
        <label htmlFor="fA">Answer
          <input type="text" id="fA" required maxLength={300} value={answer} placeholder="France" onChange={(e) => setAnswer(e.target.value)} />
        </label>
        <label htmlFor="fN">Hook <em>(optional: why it's true, or what it connects to)</em>
          <input type="text" id="fN" maxLength={500} value={note} placeholder="12 zones, because of its overseas territories" onChange={(e) => setNote(e.target.value)} />
        </label>
        <div className="row">
          <button className="btn primary" type="submit" disabled={busy}>Save card</button>
          {msg && <p className="msg" role="status">{msg}</p>}
        </div>
      </form>
    </main>
  );
}
