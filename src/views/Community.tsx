import { useEffect, useState } from 'react';
import type { AppData } from '../App';
import { store } from '../lib/store';
import type { Deck, LeaderRow } from '../lib/types';

export default function Community({ data }: { data: AppData }) {
  const [search, setSearch] = useState('');
  const [decks, setDecks] = useState<Deck[] | null>(null);
  const [board, setBoard] = useState<LeaderRow[] | null>(null);
  const [reporting, setReporting] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [reported, setReported] = useState<string[]>([]);
  const cloud = store.mode === 'cloud';
  const { report } = data;

  useEffect(() => {
    if (!cloud) return;
    let live = true;
    const t = window.setTimeout(() => {
      store.publicDecks(search).then((d) => { if (live) setDecks(d); }).catch(report);
    }, 250);
    return () => { live = false; window.clearTimeout(t); };
  }, [search, cloud, report]);

  useEffect(() => {
    if (cloud) store.leaderboard().then(setBoard).catch(report);
  }, [cloud, report]);

  if (!cloud) {
    return (
      <main className="panel">
        <h2>Community needs accounts</h2>
        <p>This copy is running on this device only. Connect a Supabase project (see the README) to publish decks, study other people's decks and join the leaderboard.</p>
      </main>
    );
  }

  const studying = new Set(data.decks.map((d) => d.id));
  return (
    <main className="stack">
      <section className="stack tight" aria-label="Public decks">
        <input type="search" aria-label="Search public decks" placeholder="Search public decks" value={search} className="onpage" onChange={(e) => setSearch(e.target.value)} />
        {decks === null && <p className="empty">Loading decks…</p>}
        {decks?.length === 0 && <p className="empty">{search ? 'No public decks match that search.' : 'Nobody has published a deck yet. Make one of yours public from the Decks tab.'}</p>}
        {decks?.map((d) => (
          <div className="item" key={d.id}>
            <p className="q">{d.title}</p>
            {d.description && <p className="a">{d.description}</p>}
            <div className="meta">
              <span>{d.card_count} {d.card_count === 1 ? 'card' : 'cards'}</span>
              <span>by {d.owner_name ?? 'someone'}</span>
              {studying.has(d.id)
                ? <span>studying</span>
                : <button className="link" type="button" onClick={() => store.subscribe(d.id).then(data.reload).catch(report)}>Study this deck</button>}
              {reported.includes(d.id)
                ? <span>reported</span>
                : <button className="link danger" type="button" onClick={() => { setReporting(d.id); setReason(''); }}>Report</button>}
            </div>
            {reporting === d.id && (
              <div className="row">
                <input type="text" aria-label="What is wrong with this deck?" placeholder="What is wrong with this deck?" maxLength={300} value={reason} className="grow" onChange={(e) => setReason(e.target.value)} />
                <button className="btn quiet" type="button" onClick={() => { store.reportDeck(d.id, reason.trim()).then(() => setReported((r) => [...r, d.id])).catch(report); setReporting(null); }}>Send report</button>
                <button className="btn quiet" type="button" onClick={() => setReporting(null)}>Cancel</button>
              </div>
            )}
          </div>
        ))}
      </section>
      <section className="panel" aria-label="Leaderboard">
        <h2>Most reviews this week</h2>
        {!data.user?.username && <p>Pick a username on the You tab to appear here.</p>}
        {board === null && <p>Loading…</p>}
        {board?.length === 0 && <p>No reviews from named players in the last 7 days.</p>}
        {board && board.length > 0 && (
          <ol className="board">
            {board.map((r, i) => (
              <li key={r.username}><span className="rank">{i + 1}</span><span className="name">{r.username}{r.username === data.user?.username ? ' (you)' : ''}</span><span className="n">{r.reviews}</span></li>
            ))}
          </ol>
        )}
      </section>
    </main>
  );
}
