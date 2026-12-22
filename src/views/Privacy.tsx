import { isContactEmail } from '../lib/buildEnv';
import { store } from '../lib/store';
import { TURNSTILE_SITE_KEY } from '../lib/turnstile';

const contact = import.meta.env.VITE_CONTACT_EMAIL as string | undefined;

/** What Retrivia keeps and who can see it. Reachable from the footer, signed in or not. */
export default function Privacy() {
  const address = isContactEmail(contact) ? <a href={`mailto:${contact}`}>{contact}</a> : null;
  const cloud = store.mode === 'cloud';

  return (
    <>
      {cloud ? (
        <section className="panel">
          <h2>Who runs Retrivia</h2>
          <p>Retrivia is run by the operator of retrivia.app. {address ? <>To reach them, write to {address}.</> : 'The contact address is not configured in this build.'}</p>
        </section>
      ) : (
        <section className="panel">
          <h2>This copy</h2>
          <p>This copy of Retrivia has no accounts and keeps your cards in this browser only. Nothing you add is sent to a server.</p>
        </section>
      )}

      {cloud && (
        <>
          <section className="panel">
            <h2>What is kept when you have an account</h2>
            <p>Your email address, which is used to sign you in and to send you the sign-in link.</p>
            <p>A password, if you set one. The sign-in service handles it.</p>
            <p>For each session the sign-in service also keeps your IP address, a description of your browser and when you signed in.</p>
            <p>A username, if you choose one.</p>
            <p>Your decks and cards, the shared decks you study and the questions you save, each with the time you added it; for each card you study, when you first saw it, when you last reviewed it, how many times you have reviewed it and how often you forgot it; and how many reviews you did each day, with the time of the last one.</p>
            <p>Every round you play on the Play tab: which questions you were asked, the subjects, difficulty and timer you chose, and for each question the answer you typed, whether it was right, whether you used a hint or a second try, whether time ran out, and when you answered. Other users cannot see any of it.</p>
            <p>Reports you send about a deck, with your reason. Other users cannot read them, and neither can the deck's owner. The operator reads them.</p>
          </section>

          <section className="panel">
            <h2>What other people can see</h2>
            <p>Anyone signed in to Retrivia can read your profile: your username, if you choose one, when you joined, and the random account number that also marks your public decks. Anyone who is not signed in can read none of it.</p>
            <p>Your username appears next to the decks you make public.</p>
            <p>The cards in a deck you make public can be read by anyone signed in, unless the operator hides the deck.</p>
            <p>Your private decks, your review schedule and your daily review counts are not shown to other users. Your email address is kept apart from your profile and is not shown to them either.</p>
            <p>The operator of retrivia.app can read everything stored for your account, including your email address and your private decks, and can hide a public deck from everyone but its owner.</p>
          </section>
        </>
      )}

      <section className="panel">
        <h2>What stays in your browser</h2>
        {cloud ? (
          <p>Your sign-in session, so you stay signed in, and two saved preferences: whether Review asks you to type answers or lets you grade yourself, and the timer you chose for Play (off, relaxed or fast). They are kept in your browser's local storage.</p>
        ) : (
          <p>Your decks, cards, review schedule and daily review counts, the rounds you play on the Play tab with the answers you typed, and two saved preferences: whether Review asks you to type answers or lets you grade yourself, and the timer you chose for Play (off, relaxed or fast). They are kept in your browser's local storage, and clearing this site's data in your browser erases them.</p>
        )}
        <p>The app does not set cookies.</p>
      </section>

      <section className="panel">
        <h2>Who else handles your data</h2>
        {cloud && <p>Supabase provides the database and the sign-in.</p>}
        {cloud && <p>Resend delivers the sign-in emails, so it handles your email address and the message.</p>}
        {cloud && <p>Cloudflare serves the site.{TURNSTILE_SITE_KEY ? ' It also runs the bot check on the sign-in page, Turnstile, which looks at your browser and your connection to tell people from bots.' : ''}</p>}
        {cloud && <p>GitHub stores the nightly backups of the database, in a private place only the operator can open.</p>}
        <p>The fonts load from Google Fonts, so your browser contacts Google when you open Retrivia.</p>
        <p>Retrivia has no analytics and no advertising scripts.</p>
      </section>

      {cloud && (
        <section className="panel">
          <h2>Your choices</h2>
          <p>Delete account on the You tab removes from the database, at once, your account, your username, your decks and their cards, your saved questions and studied decks, your review schedule and daily counts, your Play rounds and answers, and the reports you sent. Public decks go too, so people studying them lose them along with their progress on those cards. It cannot be undone. A copy of the database is saved every night and kept for 30 days, so what you delete stays in those copies until they expire. Records of your sign-ins, with your email address and IP address, may stay in the sign-in service's logs after the account is gone.</p>
          <p>Clear play history on the You tab deletes your Play rounds and answers and keeps everything else.</p>
          <p>You can change your username on the You tab.</p>
          <p>To ask for a copy of your data, or anything else about it, write to the contact address above.</p>
        </section>
      )}

      <p className="foot">Last updated: 22 December 2026</p>
    </>
  );
}
