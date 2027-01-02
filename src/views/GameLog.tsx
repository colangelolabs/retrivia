import { MathText } from '../components/MathText';
import type { Entry } from '../lib/game';
import { historyLines } from '../lib/history';

/** What has happened in a game, newest first, for the game master's phone. */
export default function GameLog({ log, nameOf }: { log: Entry[]; nameOf?: (id: string, then: string) => string }) {
  const lines = historyLines(log, nameOf);
  if (!lines.length) return <p>Nothing yet. Each ruling and each change to the points shows up here.</p>;
  return (
    <ol className="history">
      {lines.map((l, i) => (
        <li key={lines.length - i}>
          <p><b>{l.title}</b>{l.points !== 0 && <b className={l.points > 0 ? 'up' : 'down'}>{l.points > 0 ? '+' : '−'}{Math.abs(l.points)}</b>}</p>
          {l.about && <small>{l.about}</small>}
          {l.text && <small><MathText text={l.text} /></small>}
          {l.answer && <small>Answer: <MathText text={l.answer} /></small>}
        </li>
      ))}
    </ol>
  );
}
