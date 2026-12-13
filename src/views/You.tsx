import { useState, type FormEvent } from 'react';
import type { AppData } from '../App';
import { streakOf } from '../lib/srs';
import { store } from '../lib/store';

export function SignIn({ report }: { report: (e: unknown) => void }) {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await store.signIn(email.trim());
      setSent(true);
    } catch (err) {
      report(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="panel" onSubmit={submit}>
      <h2>Sign in</h2>
      <p>Remember the trivia you learn. Enter your email and we will send a sign-in link, no password needed.</p>
      <label htmlFor="email">Email<input type="email" id="email" required value={email} autoComplete="email" onChange={(e) => setEmail(e.target.value)} /></label>
      <div className="row">
        <button className="btn primary" type="submit" disabled={busy}>Send sign-in link</button>
        {sent && <p className="msg" role="status">Link sent. Open it on this device.</p>}
      </div>
    </form>
  );
}

export default function You({ data, now }: { data: AppData; now: number }) {
  const [name, setName] = useState(data.user?.username ?? '');
  const [msg, setMsg] = useState('');
  const total = Object.values(data.days).reduce((a, b) => a + b, 0);

  async function save(e: FormEvent) {
    e.preventDefault();
    setMsg('');
    try {
      await store.setUsername(name.trim());
      await data.reload();
      setMsg('Username saved.');
    } catch (err) {
      data.report(err);
    }
  }

  return (
    <main className="stack">
      <section className="panel">
        <h2>Your progress</h2>
        <p>{streakOf(data.days, now)} day streak · {total} reviews in the last 400 days · {data.cards.length} cards across {data.decks.length} {data.decks.length === 1 ? 'deck' : 'decks'}</p>
      </section>
      {store.mode === 'local' ? (
        <section className="panel">
          <h2>On this device only</h2>
          <p>No account is in use. Cards are kept in this browser and will not follow you to another device. Connect a Supabase project (see the README) to add accounts.</p>
        </section>
      ) : (
        <>
          <form className="panel" onSubmit={save}>
            <h2>Username</h2>
            <p>Shown on decks you publish and on the leaderboard. 3 to 20 letters, digits or underscores.</p>
            <label htmlFor="uname">Username<input type="text" id="uname" required pattern="[A-Za-z0-9_]{3,20}" value={name} onChange={(e) => setName(e.target.value)} /></label>
            <div className="row"><button className="btn primary" type="submit">Save username</button>{msg && <p className="msg" role="status">{msg}</p>}</div>
          </form>
          <section className="panel">
            <h2>Account</h2>
            <p>Signed in as {data.user?.email ?? 'unknown'}.</p>
            <div className="row"><button className="btn quiet" type="button" onClick={() => store.signOut().catch(data.report)}>Sign out</button></div>
          </section>
        </>
      )}
      <section className="panel">
        <h2>Credits</h2>
        <p>Library questions marked as such come from the <a href="https://opentdb.com" target="_blank" rel="noreferrer">Open Trivia Database</a>, used and shared under the <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">Creative Commons Attribution-ShareAlike 4.0</a> license. Some were filtered out or had formatting cleaned up.</p>
        <p>Flag images come from the <a href="https://github.com/lipis/flag-icons" target="_blank" rel="noreferrer">flag-icons</a> project (MIT license).</p>
      </section>
    </main>
  );
}
