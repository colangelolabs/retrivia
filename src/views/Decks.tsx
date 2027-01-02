import { useState, type FormEvent } from 'react';
import type { AppData } from '../App';
import { DAY, STAGES, stageOf, startOfDay } from '../lib/srs';
import { store } from '../lib/store';
import type { Card, Deck } from '../lib/types';
import { difficultyName, subjectName } from '../lib/subjects';
import { SubjectFields, parseAlternatives } from './Add';
import { MathText } from '../components/MathText';

function dueLabel(due: number | undefined, now: number): string {
  if (due === undefined) return 'new';
  if (due <= now) return 'due now';
  const d = Math.round((startOfDay(due) - startOfDay(now)) / DAY);
  return d === 0 ? 'later today' : d === 1 ? 'tomorrow' : `in ${d} days`;
}

function CardRow({ card, editable, data, now, onRemove }: { card: Card; editable: boolean; data: AppData; now: number; onRemove?: () => void }) {
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [q, setQ] = useState(card.question);
  const [a, setA] = useState(card.answer);
  const [n, setN] = useState(card.note);
  const [alts, setAlts] = useState(card.alternatives.join('\n'));
  const [subject, setSubject] = useState(card.subject);
  const [difficulty, setDifficulty] = useState(card.difficulty);
  const p = data.progress[card.id];
  const run = (fn: () => Promise<void>) => fn().then(data.reload).catch(data.report);

  if (editing) {
    return (
      <div className="item nested">
        <textarea aria-label="Question" value={q} maxLength={500} onChange={(e) => setQ(e.target.value)} />
        <input type="text" aria-label="Answer" value={a} maxLength={300} onChange={(e) => setA(e.target.value)} />
        <textarea aria-label="Also accept, one per line" className="short" placeholder="Also accept (optional, one per line)" value={alts} onChange={(e) => setAlts(e.target.value)} />
        <input type="text" aria-label="Hook" placeholder="Hook (optional)" value={n} maxLength={500} onChange={(e) => setN(e.target.value)} />
        <SubjectFields idPrefix={`e-${card.id}-`} subject={subject} difficulty={difficulty} onSubject={setSubject} onDifficulty={setDifficulty} />
        <div className="row">
          <button className="btn primary" type="button" disabled={!q.trim() || !a.trim()} onClick={() => { setEditing(false); void run(() => store.updateCard(card.id, { question: q.trim(), answer: a.trim(), note: n.trim(), alternatives: parseAlternatives(alts), subject, difficulty })); }}>Save changes</button>
          <button className="btn quiet" type="button" onClick={() => setEditing(false)}>Cancel</button>
        </div>
      </div>
    );
  }
  return (
    <div className="item nested">
      <p className="q"><MathText text={card.question} />{card.image ? ' (picture question)' : ''}</p>
      <p className="a"><MathText text={card.answer} />{card.alternatives.length ? ` (also: ${card.alternatives.join(', ')})` : ''}{card.note ? `  ·  ${card.note}` : ''}</p>
      <div className="meta">
        <span className={p && p.due <= now ? 'duenow' : ''}>{dueLabel(p?.due, now)}</span>
        <span>{STAGES[stageOf(p)].toLowerCase()}</span>
        <span>{subjectName(card.subject)}, {difficultyName(card.difficulty).toLowerCase()}</span>
        {onRemove && <button className="link danger" type="button" onClick={onRemove}>Remove</button>}
        {editable && <button className="link" type="button" onClick={() => setEditing(true)}>Edit</button>}
        {editable && (confirm
          ? <button className="link danger" type="button" onClick={() => void run(() => store.deleteCard(card.id))}>Tap again to delete</button>
          : <button className="link danger" type="button" onClick={() => setConfirm(true)}>Delete</button>)}
      </div>
    </div>
  );
}

function DeckItem({ deck, data, now }: { deck: Deck; data: AppData; now: number }) {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const cards = data.cards.filter((c) => c.deck_id === deck.id);
  const run = (fn: () => Promise<void>) => fn().then(data.reload).catch(data.report);

  return (
    <div className="item">
      <p className="q">{deck.title}</p>
      {deck.description && <p className="a">{deck.description}</p>}
      <div className="meta">
        <span>{cards.length} {cards.length === 1 ? 'card' : 'cards'}</span>
        {!deck.owned && <span>by {deck.owner_name ?? 'someone'}</span>}
        {deck.owned && deck.is_public && <span>public</span>}
        <button className="link" type="button" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide cards' : 'Show cards'}</button>
        {!deck.owned && <button className="link danger" type="button" onClick={() => void run(() => store.unsubscribe(deck.id))}>Stop studying</button>}
        {deck.owned && (confirm
          ? <button className="link danger" type="button" onClick={() => void run(() => store.deleteDeck(deck.id))}>Tap again to delete deck and cards</button>
          : <button className="link danger" type="button" onClick={() => setConfirm(true)}>Delete</button>)}
      </div>
      {deck.owned && store.mode === 'cloud' && (
        <label className="check" htmlFor={`pub-${deck.id}`}>
          <input type="checkbox" id={`pub-${deck.id}`} checked={deck.is_public} onChange={(e) => void run(() => store.updateDeck(deck.id, { is_public: e.target.checked }))} />
          Public: anyone signed in can find and study this deck
        </label>
      )}
      {open && (
        <div className="stack tight">
          {cards.length === 0 && <p className="empty">No cards in this deck yet.</p>}
          {cards.map((c) => <CardRow key={c.id} card={c} editable={deck.owned} data={data} now={now} />)}
        </div>
      )}
    </div>
  );
}

export default function Decks({ data, now }: { data: AppData; now: number }) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const own = data.decks.filter((d) => d.owned);
  const studying = data.decks.filter((d) => !d.owned);
  const saved = data.cards.filter((c) => data.picked.has(c.id));

  async function create(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    try {
      await store.createDeck(title.trim(), description.trim(), false);
      setTitle(''); setDescription('');
      await data.reload();
    } catch (err) {
      data.report(err);
    }
  }

  return (
    <main className="stack">
      <section className="stack tight" aria-label="Your decks">
        {own.length === 0 && <p className="empty">You have no decks yet. Make one below, or add a question and one is made for you.</p>}
        {own.map((d) => <DeckItem key={d.id} deck={d} data={data} now={now} />)}
      </section>
      {studying.length > 0 && (
        <section className="stack tight" aria-label="Decks you are studying">
          <p className="notice">Decks from other people that you are studying</p>
          {studying.map((d) => <DeckItem key={d.id} deck={d} data={data} now={now} />)}
        </section>
      )}
      {saved.length > 0 && (
        <section className="stack tight" aria-label="Saved questions">
          <p className="notice">Single questions you saved from Play or from the duplicate check</p>
          {saved.map((c) => <CardRow key={c.id} card={c} editable={false} data={data} now={now} onRemove={() => void store.unpickCard(c.id).then(data.reload).catch(data.report)} />)}
        </section>
      )}
      <form className="panel" onSubmit={create} autoComplete="off">
        <h2>New deck</h2>
        <label htmlFor="dTitle">Name<input type="text" id="dTitle" required maxLength={80} value={title} placeholder="Pub quiz, December" onChange={(e) => setTitle(e.target.value)} /></label>
        <label htmlFor="dDesc">Description <em>(optional)</em><input type="text" id="dDesc" maxLength={300} value={description} onChange={(e) => setDescription(e.target.value)} /></label>
        <div className="row"><button className="btn primary" type="submit">Create deck</button></div>
      </form>
    </main>
  );
}
