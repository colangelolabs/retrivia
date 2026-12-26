# Retrivia

Remember the trivia you learn. You add questions, the app quizzes you on a spaced-repetition
schedule, and decks can be made public for other people to study.

React + TypeScript + Vite, with Supabase for accounts and data.

## Run it

```sh
npm ci
npm run dev
```

With no configuration the app runs on this device only: cards are kept in the browser's
localStorage, and the Community tab is switched off. That is enough to try it. Node 22.12 or newer is
required (`engines` in `package.json`). CI runs on Node 24.

On every pull request, and on every push to `main`, CI (`.github/workflows/ci.yml`) type-checks and
builds the app, runs `npm test`, runs `npm audit` for high-severity advisories, and scans the full
history for secrets with gitleaks.

## Connect Supabase (accounts, shared decks, leaderboard)

1. Create a project at supabase.com.
2. Open the SQL editor, paste `supabase/schema.sql` and run it once.
3. Copy `.env.example` to `.env.local` and fill in the project URL and anon key (Settings > API), and
   set `VITE_CONTACT_EMAIL` to the address people can write to about their data. The privacy page
   shows it.
4. Under Authentication > URL Configuration, set the Site URL to where the app runs
   (`http://localhost:5173` for development) and add your production URL to the redirect list.
5. Restart `npm run dev`. Sign-in is by emailed link.

Supabase's built-in email sender is rate-limited to a few messages an hour; set up your own
SMTP provider under Authentication before inviting other people.

## Deploy

`npm run build` writes a static site to `dist/`. Any static host works (Vercel, Netlify,
Cloudflare Pages). Set the two `VITE_SUPABASE_*` variables and `VITE_CONTACT_EMAIL` in the host's
build settings. With the Supabase variables set and `VITE_CONTACT_EMAIL` unset or not a single email
address, `npm run build` stops with a message naming it; `npm run dev` does not.

The privacy page names retrivia.app, Cloudflare and Supabase. If you run a copy elsewhere, edit
`src/views/Privacy.tsx` to match your own hosting and operator.

## How it fits together

| Path | What it holds |
| --- | --- |
| `src/lib/srs.ts` | The review schedule and the daily queue. Pure functions, covered by `npm test`. |
| `src/lib/match.ts` | Checks a typed answer: exact, alternative, shorthand, typo or unfinished. Covered by `npm test`. |
| `src/lib/buildEnv.ts` | Which build variables must be set, checked by `vite.config.ts` before a build. Covered by `npm test`. |
| `src/lib/aliases.ts` | The built-in list of shorthands (USA, JFK, WWII and so on). Add a line to accept more. |
| `src/lib/types.ts` | Data shapes and the `Store` interface the screens talk to. |
| `src/lib/supabaseStore.ts` | `Store` backed by Supabase. |
| `src/lib/localStore.ts` | `Store` backed by localStorage, for running without a backend. |
| `src/views/` | One file per tab: Review, Play, Add, Decks, Community, You. `Privacy.tsx` is the privacy notice, linked from every screen's footer. |
| `src/lib/subjects.ts` | The subject list and difficulty levels. |
| `src/lib/images.ts` | Turns a card's picture key (such as `flag:fr`) into an image. |
| `supabase/seed/` | SQL that loads the built-in library: Open Trivia Database and flags. |
| `supabase/schema.sql` | Tables, row-level security policies and the database functions. |
| `src/quizzes/` | The public quiz pages: one content file each, and the code that turns them into HTML. |
| `scripts/quizPages.ts` | The Vite plugin that writes those pages and the sitemap into the build. |

### Public quiz pages

Everything in the app needs an account, so search engines see only its first screen. The pages under
`/quizzes` are for people without one. They are plain HTML written at build time by
`scripts/quizPages.ts`, with every question and answer in the page itself; `public/quizzes/quiz.js`
adds the scoring, the second go at missed questions and the printed answer key. Nothing a visitor
does there is stored or sent.

- **To add a quiz**, copy a content file in `src/quizzes/` and list it in `index.ts`. The address, link
  preview, structured data and sitemap entry follow from it, and `npm test` checks them.
- **Every question records the pages it was checked against**, and each quiz the day of the last
  check, shown at the foot of the page. Facts that change, such as capitals, need checking again.
- **The questions are written for these pages.** Open Trivia Database questions are CC BY-SA and would
  bring that license with them.
- Titles stay within 60 characters and descriptions within 160, which is about what search results show.

### Data model

- `decks` belong to one owner and are private until `is_public` is set.
- `cards` belong to a deck. Only the deck's owner can change them.
- `deck_subscriptions` records a user studying someone else's public deck.
- `card_progress` holds each user's own schedule for each card, so one shared card has a
  separate review history per person.
- `review_days` counts reviews per user per day. It drives the streak and, through the
  `weekly_leaderboard()` function, the leaderboard. Only users who picked a username appear.
- `play_rounds` records each Play round: the questions dealt, in order, and the settings used.
  `play_answers` records each answer in it. Both are private to the player and are deleted with
  the account.

### The question bank

Every card in a public deck is part of one shared bank. Each card has a subject (15 of them,
listed in `src/lib/subjects.ts`), a difficulty from 1 to 3, a source and a license.

- **Play** draws random questions from the bank, filtered by subject and difficulty
  (`sample_cards()`), and lets you save any of them into your reviews. A saved question is a row
  in `card_picks`, not a copy, so there is still one version of it.
- **Duplicate check.** While you type a new question, `similar_cards()` looks for existing
  questions with similar wording (trigram similarity). The same wording
  (ignoring case, punctuation and articles) must be reused instead of copied; looser matches
  are shown as suggestions that the author can dismiss.
- **Built-in library.** A library account that cannot sign in owns the decks loaded by
  `supabase/seed/`: about 3,760 questions from the [Open Trivia Database](https://opentdb.com),
  1,000 generated from [Wikidata](https://www.wikidata.org) (public domain) and 195 flag questions.
- **Balanced rounds.** A mixed round takes questions one subject at a time, so the largest
  subject (video games) does not crowd out the rest.
- **Pictures.** A card can carry a picture key in `image`. Only `flag:<country code>` exists so
  far, drawn from the `flag-icons` package. Users cannot set it yet.

Open Trivia Database questions are licensed CC BY-SA 4.0. That allows commercial use, but it
requires credit (given on the credits page, linked from every screen's footer) and requires that those
questions, and any edited versions of them, stay available under the same license. Each card
records its `source` and `license` so they can be exported or removed as a set.

### Play history and statistics

Every Play round is saved as it is played, so a round abandoned halfway still counts for the
questions answered.

- **Past rounds** are listed on the Play tab. Any of them can be replayed with the same
  questions; replays of one set are linked (`replay_of`), and the score screen of a replay says
  how it went last time and how many questions flipped each way.
- **Statistics** on the You tab show lifetime answers and the share right for each subject
  (`play_stats()`). A subject is suggested for practice once it has 10 answers and scores under
  80% (`src/lib/playStats.ts`).
- **Clear play history** on the You tab deletes every saved round and answer.

An answer's subject and difficulty are copied from the card by the database when it is
recorded, so the statistics survive a card being edited or deleted. The right-or-wrong result is
whatever the browser reported. That is fine for a person's own statistics and is why none of
this feeds the leaderboard.

Only Play is recorded. Reviews keep each card's current schedule and a daily count, not a
history of every review.

### Typed answers

Review asks you to type the answer (you can switch to grading yourself). An answer is checked
in this order:

1. Exact match, ignoring capitals, accents, punctuation, articles and simple plurals. Numbers,
   Roman numerals and word shorthands are unified, so "Henry VIII" equals "Henry the Eighth".
2. One of the card's own "Also accept" answers.
3. A built-in shorthand from `aliases.ts`, unless the question itself contains it (typing
   "NASA" does not answer "What does NASA stand for?").
4. A near miss asks "Did you mean ...?" and counts only once confirmed: one typo in answers of
   5 to 9 letters, two in longer ones, or the first half of a long answer. Answers containing
   digits must be exact.

Checking currently runs in the browser, which is fine for private study. A leaderboard based
on typed answers needs it moved to the server.

### Limits and moderation

- An account can own 50 decks, a deck can hold 500 cards, and a user can study 100 shared decks
  and save 1,000 single questions. Library decks are exempt from the size limits. A round holds
  at most 50 questions and an account can start 200 rounds a day. The deck, card, subscription,
  saved-question and daily round limits hold under parallel requests: each quota trigger takes an
  advisory lock on the owner, deck or user it counts, so concurrent inserts for the same one run
  in turn.
- Review counts are written only by the `record_review()` database function: one per second,
  500 per day, and only for today's date give or take a day.
- Anyone can report a public deck from the Community tab. Reports land in the `deck_reports`
  table. To take a deck down, set `hidden_by_admin` to true on its row in the Supabase table
  editor; its owner still sees it, nobody else does.
- `supabase/tests/rls.sql` checks the access rules and the limits as signed-in test users and
  rolls itself back. Run it in the SQL editor after changing any policy or limit.
  `supabase/tests/quota_lock.sql` is a two-tab check that the deck quota trigger's lock works; run
  it after changing how the quota triggers lock.
- `public/_headers` sets the content security policy and other security headers. If you load
  anything from a new domain, add it there.

### Schedule

A simplified SM-2. A card recalled every time is seen again after 1 day, 6 days, 15 days,
about 5 weeks, 3 months, 8 months, then years. A forgotten card returns in 10 minutes and
starts over with a lower ease. At most 20 new cards are introduced per day
(`NEW_PER_DAY` in `srs.ts`) so that subscribing to a large deck does not flood the queue.

### Signing in

Accounts are identified by email. Anyone can sign in with a one-time emailed link; once signed
in, a password can be set on the You tab and used instead. New sign-ups are controlled by the
"Allow new users to sign up" setting in the Supabase dashboard.

An account can be deleted from the You tab by typing its email address to confirm. That removes
the account and everything it owns: decks (public ones too, so people studying them lose them and
their progress on those cards), cards, review history and username. It cannot be undone. The
`delete_account()` database function does the work and acts only on the signed-in user. It does
not reach the sign-in service's own logs, where records of sign-ins (email address, IP address) may
remain.

## Not built yet

- Reminders. A web app can send push notifications, but that needs a service worker and a
  server-side sender.
- Offline use. Reviews need a connection when Supabase is configured.
- A moderation screen. Reports are handled by hand in the Supabase dashboard for now.
- Bot protection (CAPTCHA) on the sign-in form.
- Following people; the leaderboard is global.
- Drafting cards from pasted notes with an AI model (needs a server-side API key).
- Copying a public deck to edit your own version.
- Playing against other people, remotely or in the same room.
- Map questions (find a country) and typeset maths. Numeric answers already work.
- Letting users attach their own pictures, which needs image storage and moderation.
- A server-side duplicate check. Today the check runs in the app, so it guides honest users
  but does not stop someone calling the API directly.

## License

[GNU Affero General Public License v3.0](LICENSE). If you run a modified copy of Retrivia as a
service, you must make your changes available to its users under the same license.
