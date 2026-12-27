# Roadmap

What is planned and not yet built, in rough order. `README.md` describes
what exists; this file is only for what does not. When something here is
built, delete its entry in the same pull request.

## Next

- **Packs.** A section listing themed decks (flags, capitals, chemical
  elements and the rest of the library) with the player's progress in each.
  Needs a definition of mastery for a pack, for example the share of its
  cards at long review intervals.
- **Biblical trivia pack.** The text is public domain; the questions need
  writing and checking. The nightly question job can be pointed at it.
- **Maths questions by formula.** Arithmetic, percentages and simple
  algebra generated with exact numeric answers, to fill the thinnest
  subject.

## Statistics

Play rounds are recorded from the day that feature merges. These build on
that record and need weeks of data before they mean anything.

- **Progress over time.** Charts of accuracy by subject per week or month.
- **Goals.** A target the player sets, such as a score in a subject or a
  number of rounds a week, with progress toward it. Decide which numbers
  matter after using the statistics page for a while.
- **Review history.** Reviews keep each card's current schedule and a daily
  count, not a record of every review. Recording them would allow "how has
  my recall changed" for the spaced-repetition side.

## Playing with other people

- **Set lists.** A quiz as an ordered, curated list of questions, each
  marked as buzzer, typed, or closest-number. Replaying a past round's
  question set already exists and is most of the storage this needs.
- **More for hosted games.** A time limit for buzzing; teams; a QR code to join.
- **Comparing scores with others** on the same question set. Depends on
  set lists, and on the anti-cheating work, because a browser-reported
  score cannot be ranked.

## Content

- **Language packs.** Vocabulary and phrases. A different kind of question:
  the direction of translation, accents, non-Latin scripts and how typed
  answers are matched all need design first.
- **Map questions.** Find a country or city on a map.
- **Typeset maths.** Rendering formulas in a question. Numeric answers
  already work.
- **Pictures from users.** Needs image storage and moderation.
- **A Wikidata set to replace the Open Trivia Database questions**, if the
  share-alike license on those becomes a constraint.

## Before opening sign-ups

- **Turn on keeping missed quiz questions.** Run `supabase/seed/quizzes.sql`, then set `SIGN_UPS_OPEN` in
  `src/quizzes/render.ts` in the change that opens sign-ups. The waiting list is in one browser, so a
  sign-in link opened in another one, such as a mail app's own, does not find it.
- **Sending email.** Sign-in links currently go through Supabase's built-in
  sender, which is limited to a few messages an hour. A sending service is
  needed, and the domain's SPF record then has to allow it.
- **Bot protection** on the sign-in form.
- **Anti-cheating**: answers checked and timers kept by the server, and a
  leaderboard ranked on something a browser cannot fake.
- **An AI answer judge** for answers that are right but too general or
  worded differently, so it can reply "be more specific" instead of marking
  them wrong.
- **A moderation screen.** Reports are handled by hand in the Supabase
  dashboard.

## Operations

- **Access-rule checks in CI.** `supabase/tests/rls.sql` is run by hand
  against the live database. Running it automatically needs a test
  database.
- **Backups.** The free Supabase plan keeps none. Either a paid plan or a
  scheduled export.
