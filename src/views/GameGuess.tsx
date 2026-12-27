import { useState, type FormEvent } from 'react';
import { MAX_DIGITS, pointsFor, type View } from '../lib/game';
import { commas, inWords } from '../lib/numbers';
import { stay } from '../lib/phone';

/** The last closest guess sent from this device, and whether the host has it. After a reload only the host knows the value. */
export interface Sent { value: number | null; arrived: boolean }

/** Where a player types a closest guess. */
export function GuessEntry({ unit, points, sent, onGuess }: { unit: string; points: number; sent: Sent | null; onGuess: (value: number) => void }) {
  const [typed, setTyped] = useState('');
  const [editing, setEditing] = useState(false);
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!typed) return;
    onGuess(Number(typed));
    setEditing(false);
  }
  if (sent && !editing) {
    return (
      <div className="guess" role="status">
        {sent.value !== null && <p className="line">Your guess<b>{commas(sent.value, unit)}</b></p>}
        <p className="line"><small>{!sent.arrived ? 'Sending it…' : `${sent.value === null ? 'Your guess is' : 'It’s'} in. Nobody sees it until the answer is shown.`}</small></p>
        <button className="btn quiet" type="button" onClick={() => { setTyped(String(sent.value ?? '')); setEditing(true); }}>Change it</button>
      </div>
    );
  }
  const words = inWords(Number(typed));
  return (
    <form className="guess" onSubmit={submit}>
      <label htmlFor="guess">{unit === 'year' ? 'Which year?' : `How many ${unit}?`}</label>
      <div className="row">
        <input type="text" id="guess" className="grow" inputMode="numeric" enterKeyHint="send" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, MAX_DIGITS))} />
        {unit !== 'year' && <button className="btn" type="button" aria-label="Add three zeros" disabled={!Number(typed) || typed.length > MAX_DIGITS - 3} {...stay} onClick={() => setTyped(`${typed}000`)}>+000</button>}
      </div>
      <p className="readout" role="status">{typed && unit !== 'year' ? `${commas(Number(typed))}${words && ` (${words})`}` : `The closest guess wins ${points}.`}</p>
      <button className="btn primary" type="submit" disabled={!typed} {...stay}>Send my guess</button>
    </form>
  );
}

/** Everyone's guess, the closest first, once the answer is shown. */
export function Guesses({ view, nameOf }: { view: View; nameOf: (id: string) => string }) {
  const { question, results } = view;
  if (!question?.unit || !results) return null;
  if (!results.length) return <p className="hook">Nobody sent a guess.</p>;
  const { unit } = question;
  return (
    <ol className={`guesses${results.length > 6 ? ' two' : ''}`} aria-label="Guesses">
      {results.map((r) => (
        <li key={r.id} className={view.marks[r.id] === 'right' ? 'won' : ''}>
          <span className="grow">{nameOf(r.id)}{view.marks[r.id] === 'right' && ` +${pointsFor(question.level)}`}</span>
          <span><b>{commas(r.value, unit)}</b><small>{r.off ? `off by ${commas(r.off)}` : 'exactly right'}</small></span>
        </li>
      ))}
    </ol>
  );
}
