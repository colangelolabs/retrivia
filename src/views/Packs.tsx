import { useEffect, useMemo, useState } from 'react';
import type { AppData } from '../App';
import { MASTERED_PERCENT, packProgress, type PackProgress } from '../lib/packs';
import { NEW_PER_DAY } from '../lib/srs';
import { store } from '../lib/store';
import { SUBJECTS, subjectName } from '../lib/subjects';
import type { Pack } from '../lib/types';

function PackItem({ pack, progress, studying, data }: { pack: Pack; progress: PackProgress; studying: boolean; data: AppData }) {
  const [busy, setBusy] = useState(false);
  const { started, learned, toMaster, mastered } = progress;
  const width = (n: number) => ({ width: `${Math.min(100, (n / pack.questions) * 100)}%` });

  function toggle() {
    setBusy(true);
    (studying ? store.unsubscribe(pack.id) : store.subscribe(pack.id)).then(data.reload).catch(data.report).finally(() => setBusy(false));
  }

  return (
    <div className="item">
      <div className="packhead">
        <p className="q">{pack.title}</p>
        {mastered && <span className="chip">Mastered</span>}
      </div>
      {started > 0 && (
        <>
          <div className="packbar" aria-hidden="true"><span className="started" style={width(started)} /><span style={width(learned)} /></div>
          <p className="a">{learned} of {pack.questions} learned{started > learned && `, ${started - learned} on the way`}{!mastered && `. ${toMaster} more to master it`}.</p>
        </>
      )}
      <div className="meta">
        <span>{pack.questions} {pack.questions === 1 ? 'question' : 'questions'}</span>
        <span>{subjectName(pack.subject)}</span>
        <button className={`link${studying ? ' danger' : ''}`} type="button" disabled={busy} aria-label={`${studying ? 'Stop studying' : 'Study'} ${pack.title}`} onClick={toggle}>{studying ? 'Stop studying' : 'Study this pack'}</button>
      </div>
    </div>
  );
}

/** The built-in library's themed decks, with how much of each the player has learned. */
export default function Packs({ data }: { data: AppData }) {
  const [packs, setPacks] = useState<Pack[] | null>(null);
  const [deckOf, setDeckOf] = useState(new Map<string, string>());
  const [failed, setFailed] = useState(false);
  const [subject, setSubject] = useState('');
  const cloud = store.mode === 'cloud';

  useEffect(() => {
    if (cloud) Promise.all([store.packs(), store.reviewedDecks()]).then(([p, d]) => { setPacks(p); setDeckOf(d); }).catch(() => setFailed(true));
  }, [cloud]);
  const progress = useMemo(() => packProgress(packs ?? [], Object.values(data.progress), deckOf), [packs, data.progress, deckOf]);

  if (!cloud) {
    return (
      <main className="panel">
        <h2>Packs need accounts</h2>
        <p>This copy is running on this device only. Connect a Supabase project (see the README) to study the built-in packs.</p>
      </main>
    );
  }

  const studied = new Set(data.decks.filter((d) => d.subscribed).map((d) => d.id));
  const item = (p: Pack) => <PackItem key={p.id} pack={p} progress={progress.get(p.id)!} studying={studied.has(p.id)} data={data} />;
  const mine = (packs ?? []).filter((p) => studied.has(p.id));
  const rest = (packs ?? []).filter((p) => !studied.has(p.id) && (!subject || p.subject === subject));

  return (
    <main className="stack">
      <section className="panel" aria-label="How packs work">
        <h2>Packs</h2>
        <p>Pick a theme and its questions join your reviews, up to {NEW_PER_DAY} new ones a day. A question is learned once its reviews are a month or more apart. A pack is mastered at {MASTERED_PERCENT}% learned, and slips back if you forget.</p>
      </section>
      {/* Said here, because the app's own notice would follow the player into a game they host next. */}
      {packs === null && (failed ? <p className="notice warn" role="alert">The packs could not be loaded. Reload the page to try again.</p> : <p className="empty">Loading packs…</p>)}
      {mine.length > 0 && (
        <section className="stack tight" aria-label="Packs you are studying">
          <p className="notice">Studying now</p>
          {mine.map(item)}
        </section>
      )}
      {packs !== null && (
        <section className="stack tight" aria-label="All other packs">
          <select aria-label="Subject" className="onpage" value={subject} onChange={(e) => setSubject(e.target.value)}>
            <option value="">All subjects</option>
            {SUBJECTS.filter((s) => packs.some((p) => p.subject === s.id)).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          {rest.map(item)}
          {rest.length === 0 && <p className="empty">{packs.length ? 'You are studying every pack here.' : 'There are no packs yet.'}</p>}
        </section>
      )}
    </main>
  );
}
