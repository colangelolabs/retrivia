# Retrivia

Remember the trivia you learn. You add questions, the app quizzes you on a spaced-repetition
schedule, and decks can be made public for other people to study.

React + TypeScript + Vite, with Supabase for accounts and data.

## Run it

```sh
npm install
npm run dev
```

With no configuration the app runs on this device only: cards are kept in the browser's
localStorage, and the Community tab is switched off. That is enough to try it.

## Connect Supabase (accounts, shared decks, leaderboard)

1. Create a project at supabase.com.
2. Open the SQL editor, paste `supabase/schema.sql` and run it once.
3. Copy `.env.example` to `.env.local` and fill in the project URL and anon key (Settings > API).
4. Under Authentication > URL Configuration, set the Site URL to where the app runs
   (`http://localhost:5173` for development) and add your production URL to the redirect list.
5. Restart `npm run dev`. Sign-in is by emailed link.

Supabase's built-in email sender is rate-limited to a few messages an hour; set up your own
SMTP provider under Authentication before inviting other people.

## Deploy

`npm run build` writes a static site to `dist/`. Any static host works (Vercel, Netlify,
Cloudflare Pages). Set the two `VITE_SUPABASE_*` variables in the host's build settings.

## How it fits together

| Path | What it holds |
| --- | --- |
| `src/lib/srs.ts` | The review schedule and the daily queue. Pure functions, covered by `npm test`. |
| `src/lib/types.ts` | Data shapes and the `Store` interface the screens talk to. |
| `src/lib/supabaseStore.ts` | `Store` backed by Supabase. |
| `src/lib/localStore.ts` | `Store` backed by localStorage, for running without a backend. |
| `src/views/` | One file per tab: Review, Add, Decks, Community, You. |
| `supabase/schema.sql` | Tables, row-level security policies and two functions. |

### Data model

- `decks` belong to one owner and are private until `is_public` is set.
- `cards` belong to a deck. Only the deck's owner can change them.
- `deck_subscriptions` records a user studying someone else's public deck.
- `card_progress` holds each user's own schedule for each card, so one shared card has a
  separate review history per person.
- `review_days` counts reviews per user per day. It drives the streak and, through the
  `weekly_leaderboard()` function, the leaderboard. Only users who picked a username appear.

### Schedule

A simplified SM-2. A card recalled every time is seen again after 1 day, 6 days, 15 days,
about 5 weeks, 3 months, 8 months, then years. A forgotten card returns in 10 minutes and
starts over with a lower ease. At most 20 new cards are introduced per day
(`NEW_PER_DAY` in `srs.ts`) so that subscribing to a large deck does not flood the queue.

## Not built yet

- Reminders. A web app can send push notifications, but that needs a service worker and a
  server-side sender.
- Offline use. Reviews need a connection when Supabase is configured.
- Moderation and reporting for public decks.
- Following people; the leaderboard is global.
- Drafting cards from pasted notes with an AI model (needs a server-side API key).
- Copying a public deck to edit your own version.

## License

[GNU Affero General Public License v3.0](LICENSE). If you run a modified copy of Retrivia as a
service, you must make your changes available to its users under the same license.
