import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { AppData } from '../App';
import { streakOf } from '../lib/srs';
import { store } from '../lib/store';
import PlayStats from './PlayStats';

/** `waiting` is how many questions missed in a public quiz will go into this person's reviews once they are in. */
export function SignIn({ report, waiting = 0, onForget }: { report: (e: unknown) => void; waiting?: number; onForget?: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  // With a password filled in, sign in with it. With the field empty, email a one-time link.
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setSent(false);
    try {
      if (password) await store.signInWithPassword(email.trim(), password);
      else { await store.signIn(email.trim()); setSent(true); }
    } catch (err) {
      report(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="panel" onSubmit={submit}>
      <h2>{!waiting ? 'Sign in' : waiting === 1 ? 'Keep the one you missed' : `Keep the ${waiting} you missed`}</h2>
      {waiting
        ? <p>Type your email address and we will send you a link that signs you in. If you are new, it makes your account too. Open it in this browser, because that is where your questions are waiting.</p>
        : <p>Remember the trivia you learn. Sign in with your password, or leave it empty and we will email you a sign-in link.</p>}
      <label htmlFor="email">Email<input type="email" id="email" required value={email} autoComplete="username" onChange={(e) => setEmail(e.target.value)} /></label>
      <label htmlFor="password">Password <em>(optional)</em><input type="password" id="password" value={password} autoComplete="current-password" onChange={(e) => setPassword(e.target.value)} /></label>
      <div className="row">
        <button className="btn primary" type="submit" disabled={busy}>{password ? 'Sign in' : 'Send sign-in link'}</button>
        {!!waiting && <button className="btn quiet" type="button" onClick={onForget}>No thanks</button>}
        {sent && <p className="msg" role="status">{waiting ? 'Link sent. Open it in this browser.' : 'Link sent. Open it on this device.'}</p>}
      </div>
    </form>
  );
}

export default function You({ data, now }: { data: AppData; now: number }) {
  const [name, setName] = useState(data.user?.username ?? '');
  const [msg, setMsg] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwMsg, setPwMsg] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [typedEmail, setTypedEmail] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const deleteButton = useRef<HTMLButtonElement>(null);
  const refocusDelete = useRef(false);
  const myEmail = data.user?.email?.trim().toLowerCase();
  const emailMatches = !!myEmail && typedEmail.trim().toLowerCase() === myEmail;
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

  // After Cancel the "Delete account" button remounts, so focus returns to it once the form has closed.
  useEffect(() => {
    if (!deleting && refocusDelete.current) {
      refocusDelete.current = false;
      deleteButton.current?.focus();
    }
  }, [deleting]);

  function cancelDelete() {
    refocusDelete.current = true;
    setDeleting(false);
    setTypedEmail('');
  }

  // On success the store ends the session and the app returns to the sign-in screen, so the busy state is not cleared.
  async function deleteAccount(e: FormEvent) {
    e.preventDefault();
    if (!emailMatches || deleteBusy) return;
    setDeleteBusy(true);
    try {
      await store.deleteAccount();
    } catch (err) {
      data.report(err);
      setDeleteBusy(false);
    }
  }

  return (
    <main className="stack">
      <section className="panel">
        <h2>Your progress</h2>
        <p>{streakOf(data.days, now)} day streak · {total} reviews in the last 400 days · {data.cards.length} cards across {data.decks.length} {data.decks.length === 1 ? 'deck' : 'decks'}</p>
      </section>
      <PlayStats report={data.report} />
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
          <form className="panel" onSubmit={(e) => { e.preventDefault(); setPwMsg(''); store.setPassword(newPassword).then(() => { setNewPassword(''); setPwMsg('Password saved. You can sign in with it from now on.'); }).catch(data.report); }}>
            <h2>Password</h2>
            <p>Set a password to sign in without waiting for an email. At least 10 characters. The emailed link keeps working, and is how you get back in if you forget it.</p>
            <label htmlFor="newpw">New password<input type="password" id="newpw" required minLength={10} maxLength={72} value={newPassword} autoComplete="new-password" onChange={(e) => setNewPassword(e.target.value)} /></label>
            <div className="row"><button className="btn primary" type="submit">Save password</button>{pwMsg && <p className="msg" role="status">{pwMsg}</p>}</div>
          </form>
          <section className="panel">
            <h2>Account</h2>
            <p>Signed in as {data.user?.email ?? 'unknown'}.</p>
            <div className="row">
              <button className="btn quiet" type="button" onClick={() => store.signOut().catch(data.report)}>Sign out</button>
              {!deleting && <button className="btn danger" type="button" ref={deleteButton} onClick={() => setDeleting(true)}>Delete account</button>}
            </div>
            {deleting && (
              <form className="stack tight" onSubmit={deleteAccount}>
                <p className="notice warn">This deletes your account, your decks and cards, your review history and your username. Public decks you made disappear for the people studying them, along with their progress on those cards. This cannot be undone.</p>
                <label htmlFor="delete-email">Type your email address to confirm<input type="email" id="delete-email" autoFocus value={typedEmail} autoComplete="off" autoCapitalize="none" spellCheck={false} disabled={deleteBusy} onChange={(e) => setTypedEmail(e.target.value)} /></label>
                <div className="row">
                  <button className="btn danger" type="submit" disabled={!emailMatches || deleteBusy}>{deleteBusy ? 'Deleting…' : 'Delete my account'}</button>
                  <button className="btn quiet" type="button" disabled={deleteBusy} onClick={cancelDelete}>Cancel</button>
                </div>
              </form>
            )}
          </section>
        </>
      )}
      <Credits />
    </main>
  );
}

/** Where built-in questions and images come from. Reachable from the footer, signed in or not. */
export function Credits() {
  return (
      <section className="panel">
        <h2>Credits</h2>
        <p>Some library questions come from the <a href="https://opentdb.com" target="_blank" rel="noreferrer">Open Trivia Database</a>, used and shared under the <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">Creative Commons Attribution-ShareAlike 4.0</a> license. They are the decks published by Retrivia whose description names the Open Trivia Database. Some questions were left out and spacing was tidied; the wording is otherwise unchanged.</p>
        <p>Questions in the decks described as generated from Wikidata are built from <a href="https://www.wikidata.org" target="_blank" rel="noreferrer">Wikidata</a>, whose data is in the public domain (CC0).</p>
        <p>Flag images come from the <a href="https://github.com/lipis/flag-icons" target="_blank" rel="noreferrer">flag-icons</a> project (MIT license).</p>
        <p>On the TV, emojis are pictures from <a href="https://github.com/googlefonts/noto-emoji" target="_blank" rel="noreferrer">Noto Emoji</a> by Google (<a href="https://www.apache.org/licenses/LICENSE-2.0" target="_blank" rel="noreferrer">Apache License 2.0</a>), made smaller.</p>
      </section>
  );
}
