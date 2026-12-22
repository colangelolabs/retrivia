-- Retrivia schema. Paste into the Supabase SQL editor and run once on a new project.

create extension if not exists pg_trgm with schema extensions;

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  username text unique check (username ~ '^[A-Za-z0-9_]{3,20}$'),
  created_at timestamptz not null default now()
);

create table public.decks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  description text not null default '' check (char_length(description) <= 300),
  is_public boolean not null default false,
  -- Set by the admin in the dashboard to take a public deck down. Users cannot change it.
  hidden_by_admin boolean not null default false,
  -- Built-in decks owned by the library account. Exempt from the size limits.
  is_library boolean not null default false,
  created_at timestamptz not null default now()
);
create index decks_owner_idx on public.decks (owner_id);
create index decks_public_idx on public.decks (is_public) where is_public;

create table public.cards (
  id uuid primary key default gen_random_uuid(),
  deck_id uuid not null references public.decks on delete cascade,
  question text not null check (char_length(question) between 1 and 500),
  answer text not null check (char_length(answer) between 1 and 300),
  note text not null default '' check (char_length(note) <= 500),
  -- Other answers the author accepts. Typos and built-in shorthands are handled by the app.
  -- One dimension, at most 10 strings, none null, 600 characters in all. The case keeps
  -- array_position, which fails on a nested array, from running on one.
  alternatives text[] not null default '{}'
    check (case when coalesce(array_ndims(alternatives), 1) = 1
      then cardinality(alternatives) <= 10 and array_position(alternatives, null::text) is null and char_length(array_to_string(alternatives, '')) <= 600
      else false end),
  subject text not null default 'general' check (subject in ('general','geography','history','science','technology','math','literature','arts','music','film-tv','games','sports','pop-culture','society','mythology')),
  -- 1 easy, 2 medium, 3 hard
  difficulty smallint not null default 2 check (difficulty between 1 and 3),
  -- Picture key such as "flag:fr". The app decides what it maps to (src/lib/images.ts). Users cannot set it.
  image text check (image is null or char_length(image) <= 200),
  -- Where the question came from ("user", "opentdb", "retrivia") and its license. Users cannot set these.
  source text not null default 'user' check (char_length(source) <= 40),
  license text not null default '' check (char_length(license) <= 40),
  -- Wrong options, for questions that can also be shown as multiple choice.
  distractors text[] not null default '{}',
  created_at timestamptz not null default now()
);
create index cards_deck_idx on public.cards (deck_id);
create index cards_subject_idx on public.cards (subject, difficulty);
create index cards_question_trgm on public.cards using gin (question extensions.gin_trgm_ops);

-- A Play round: the questions dealt, in order, and the settings used.
create table public.play_rounds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  card_ids uuid[] not null check (cardinality(card_ids) between 1 and 50),
  subjects text[] not null default '{}' check (cardinality(subjects) <= 15),
  difficulties smallint[] not null default '{}' check (cardinality(difficulties) <= 3),
  timer text not null default 'off' check (timer in ('off', 'relaxed', 'fast')),
  -- The first round of the same question set, when this round is a replay.
  replay_of uuid references public.play_rounds on delete set null,
  created_at timestamptz not null default now()
);
create index play_rounds_user_idx on public.play_rounds (user_id, created_at desc);

-- One answer in a round. Subject and difficulty are copied from the card when the answer is
-- recorded, so statistics survive the card being edited or deleted later. The result is whatever
-- the browser reported: these are a person's own statistics, not a ranking.
create table public.play_answers (
  round_id uuid not null references public.play_rounds on delete cascade,
  position smallint not null check (position between 0 and 49),
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  card_id uuid references public.cards on delete set null,
  subject text not null,
  difficulty smallint not null,
  result text not null check (result in ('right', 'wrong')),
  given text not null default '' check (char_length(given) <= 200),
  helped boolean not null default false,
  timed_out boolean not null default false,
  answered_at timestamptz not null default now(),
  primary key (round_id, position)
);
create index play_answers_user_idx on public.play_answers (user_id);

-- Questions a user saved one at a time into their own reviews, without copying them.
create table public.card_picks (
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  card_id uuid not null references public.cards on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, card_id)
);
alter table public.card_picks enable row level security;

-- A user studying someone else's public deck.
create table public.deck_subscriptions (
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  deck_id uuid not null references public.decks on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, deck_id)
);

-- One row per user per card: where that user is on the review schedule.
create table public.card_progress (
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  card_id uuid not null references public.cards on delete cascade,
  due timestamptz not null,
  interval_days integer not null default 0,
  ease real not null default 2.5,
  reps integer not null default 0,
  lapses integer not null default 0,
  last_reviewed timestamptz,
  first_seen timestamptz not null default now(),
  primary key (user_id, card_id)
);

-- Reviews per user per day, for streaks. Written only by record_review().
create table public.review_days (
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  day date not null,
  reviews integer not null default 0,
  last_at timestamptz,
  primary key (user_id, day)
);

-- Reports on public decks. The admin reads these in the Supabase dashboard.
create table public.deck_reports (
  deck_id uuid not null references public.decks on delete cascade,
  reporter_id uuid not null default auth.uid() references public.profiles on delete cascade,
  reason text not null default '' check (char_length(reason) <= 300),
  created_at timestamptz not null default now(),
  primary key (deck_id, reporter_id)
);

-- Every new account gets a profile row.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Counts one review for the signed-in user. The day comes from the user's clock, so it must be
-- within a day of the server's date. At most one count per second and 500 per day.
create function public.record_review(p_day date) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in to record reviews'; end if;
  if p_day < current_date - 1 or p_day > current_date + 1 then raise exception 'Review day is out of range'; end if;
  insert into public.review_days (user_id, day, reviews, last_at) values (uid, p_day, 1, now())
  on conflict (user_id, day) do update
    set reviews = public.review_days.reviews + 1, last_at = now()
    where public.review_days.reviews < 500
      and (public.review_days.last_at is null or public.review_days.last_at < now() - interval '1 second');
end $$;

-- Top 20 by reviews in the last 7 days. Only people who chose a username appear. Nobody is granted it
-- while review counts come from the browser.
create function public.weekly_leaderboard() returns table (username text, reviews bigint)
language sql security definer stable set search_path = public as $$
  select p.username, sum(r.reviews)::bigint as reviews
  from public.review_days r join public.profiles p on p.id = r.user_id
  where r.day > current_date - 7 and p.username is not null
  group by p.username order by reviews desc limit 20;
$$;

-- Deletes the signed-in user's account. Removing the auth.users row cascades through profiles to
-- their decks, cards, picks, subscriptions, progress, review days, Play rounds and reports. It is
-- security definer because signed-in users hold no rights on auth.users; it takes no argument and acts only
-- on the caller's own id, so nothing a caller passes can select another account.
create function public.delete_account() returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in to delete your account'; end if;
  delete from auth.users where id = uid;
end $$;

-- Quotas, so one account cannot fill the database. Each function takes a transaction-level advisory
-- lock on the owner, deck or user it counts before counting, so parallel inserts for the same one run
-- in turn and each count sees the rows the one before committed, at READ COMMITTED, which PostgREST
-- uses. Library inserts take no lock.
create function public.enforce_deck_quota() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.owner_id <> '00000000-0000-4000-8000-000000000001' then
    perform pg_advisory_xact_lock(hashtextextended('quota:owner:' || new.owner_id::text, 0));
    if (select count(*) from public.decks where owner_id = new.owner_id) >= 50 then
      raise exception 'Deck limit reached (50 decks per account)';
    end if;
  end if;
  return new;
end $$;
create trigger decks_quota before insert on public.decks for each row execute function public.enforce_deck_quota();

create function public.enforce_card_quota() returns trigger
language plpgsql security definer set search_path = public as $$
declare lib boolean;
begin
  select is_library into lib from public.decks where id = new.deck_id;
  if lib is false then
    perform pg_advisory_xact_lock(hashtextextended('quota:deck:' || new.deck_id::text, 0));
    if (select count(*) from public.cards where deck_id = new.deck_id) >= 500 then
      raise exception 'Card limit reached (500 cards per deck)';
    end if;
  end if;
  return new;
end $$;
create trigger cards_quota before insert on public.cards for each row execute function public.enforce_card_quota();

create function public.enforce_subscription_quota() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('quota:user:' || new.user_id::text, 0));
  if (select count(*) from public.deck_subscriptions where user_id = new.user_id) >= 100 then
    raise exception 'You can study at most 100 shared decks';
  end if;
  return new;
end $$;
create trigger subscriptions_quota before insert on public.deck_subscriptions for each row execute function public.enforce_subscription_quota();

create function public.enforce_pick_quota() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('quota:user:' || new.user_id::text, 0));
  if (select count(*) from public.card_picks where user_id = new.user_id) >= 1000 then
    raise exception 'You can save at most 1,000 questions';
  end if;
  return new;
end $$;
create trigger picks_quota before insert on public.card_picks for each row execute function public.enforce_pick_quota();

create function public.enforce_round_quota() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('quota:user:' || new.user_id::text, 0));
  if (select count(*) from public.play_rounds where user_id = new.user_id and created_at > now() - interval '1 day') >= 200 then
    raise exception 'Round limit reached (200 rounds a day)';
  end if;
  return new;
end $$;
create trigger rounds_quota before insert on public.play_rounds for each row execute function public.enforce_round_quota();

-- Copies the card's subject and difficulty onto the answer. Runs as the caller, so a card the
-- caller cannot read cannot be answered.
create function public.fill_play_answer() returns trigger
language plpgsql security invoker set search_path = public as $$
begin
  select c.subject, c.difficulty into new.subject, new.difficulty from public.cards c where c.id = new.card_id;
  if not found then raise exception 'That question is not available'; end if;
  return new;
end $$;
create trigger play_answer_fill before insert on public.play_answers for each row execute function public.fill_play_answer();

-- Past rounds, newest first, each with its score so far.
create function public.play_history(p_limit integer) returns table (id uuid, created_at timestamptz, timer text, subjects text[], difficulties smallint[], replay_of uuid, questions integer, answered bigint, correct bigint)
language sql stable security invoker set search_path = public as $$
  select r.id, r.created_at, r.timer, r.subjects, r.difficulties, r.replay_of, cardinality(r.card_ids),
         count(a.position), count(a.position) filter (where a.result = 'right')
  from public.play_rounds r left join public.play_answers a on a.round_id = r.id
  where r.user_id = auth.uid()
  group by r.id order by r.created_at desc limit least(greatest(p_limit, 1), 200);
$$;

-- Lifetime answers and correct answers by subject and difficulty.
create function public.play_stats() returns table (subject text, difficulty smallint, answered bigint, correct bigint)
language sql stable security invoker set search_path = public as $$
  select a.subject, a.difficulty, count(*), count(*) filter (where a.result = 'right')
  from public.play_answers a where a.user_id = auth.uid() group by 1, 2;
$$;

-- Play draws only from the built-in library, so nobody is dealt a question a stranger wrote before anyone
-- has looked at it. These three functions run with the caller's own access, so they can never return a card
-- the caller could not read directly.

-- Random questions, filtered by subject and difficulty. Empty filters mean "any". Questions are
-- dealt out one subject at a time, so a subject with many questions does not dominate a mixed round.
create function public.sample_cards(p_subjects text[], p_difficulties smallint[], p_count integer) returns setof public.cards
language sql volatile security invoker set search_path = public as $$
  select c.* from public.cards c
  join (
    select c2.id, row_number() over (partition by c2.subject order by random()) as turn
    from public.cards c2 join public.decks d on d.id = c2.deck_id
    where d.is_library and not d.hidden_by_admin
      and (coalesce(cardinality(p_subjects), 0) = 0 or c2.subject = any (p_subjects))
      and (coalesce(cardinality(p_difficulties), 0) = 0 or c2.difficulty = any (p_difficulties))
  ) pick on pick.id = c.id
  order by pick.turn, random() limit least(greatest(p_count, 1), 50);
$$;

create function public.bank_counts() returns table (subject text, difficulty smallint, questions bigint)
language sql stable security invoker set search_path = public as $$
  select c.subject, c.difficulty, count(*) from public.cards c join public.decks d on d.id = c.deck_id
  where d.is_library and not d.hidden_by_admin group by 1, 2;
$$;

-- Existing questions worded like the one being typed, for the duplicate check on the Add tab.
create function public.similar_cards(p_question text) returns table (id uuid, deck_id uuid, question text, answer text, subject text, difficulty smallint, deck_title text, score real)
language sql stable security invoker set search_path = public, extensions as $$
  select c.id, c.deck_id, c.question, c.answer, c.subject, c.difficulty, d.title, similarity(c.question, p_question) as score
  from public.cards c join public.decks d on d.id = c.deck_id
  where c.question % p_question
  order by score desc limit 5;
$$;

-- Row-level security: who may see or change which rows.
create policy "own picks" on public.card_picks for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
alter table public.profiles enable row level security;
alter table public.decks enable row level security;
alter table public.cards enable row level security;
alter table public.deck_subscriptions enable row level security;
alter table public.card_progress enable row level security;
alter table public.review_days enable row level security;
alter table public.deck_reports enable row level security;
alter table public.play_rounds enable row level security;
alter table public.play_answers enable row level security;

create policy "profiles readable by signed-in users" on public.profiles for select to authenticated using (true);
create policy "update own profile" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy "read own or public decks" on public.decks for select to authenticated
  using (owner_id = auth.uid() or (is_public and not hidden_by_admin));
create policy "insert own decks" on public.decks for insert to authenticated with check (owner_id = auth.uid());
create policy "update own decks" on public.decks for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "delete own decks" on public.decks for delete to authenticated using (owner_id = auth.uid());

create policy "read cards of visible decks" on public.cards for select to authenticated
  using (exists (select 1 from public.decks d where d.id = deck_id and (d.owner_id = auth.uid() or (d.is_public and not d.hidden_by_admin))));
create policy "insert cards in own decks" on public.cards for insert to authenticated
  with check (exists (select 1 from public.decks d where d.id = deck_id and d.owner_id = auth.uid()));
create policy "update cards in own decks" on public.cards for update to authenticated
  using (exists (select 1 from public.decks d where d.id = deck_id and d.owner_id = auth.uid()));
create policy "delete cards in own decks" on public.cards for delete to authenticated
  using (exists (select 1 from public.decks d where d.id = deck_id and d.owner_id = auth.uid()));

create policy "own subscriptions" on public.deck_subscriptions for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own progress" on public.card_progress for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "read own review days" on public.review_days for select to authenticated using (user_id = auth.uid());

create policy "report public decks" on public.deck_reports for insert to authenticated
  with check (reporter_id = auth.uid() and exists (select 1 from public.decks d where d.id = deck_id and d.is_public));
create policy "read own reports" on public.deck_reports for select to authenticated using (reporter_id = auth.uid());

create policy "read own rounds" on public.play_rounds for select to authenticated using (user_id = auth.uid());
-- A replay must point at one of the caller's own rounds.
create policy "insert own rounds" on public.play_rounds for insert to authenticated
  with check (user_id = auth.uid() and (replay_of is null or exists (select 1 from public.play_rounds r where r.id = play_rounds.replay_of and r.user_id = auth.uid())));
create policy "delete own rounds" on public.play_rounds for delete to authenticated using (user_id = auth.uid());
create policy "read own answers" on public.play_answers for select to authenticated using (user_id = auth.uid());
-- An answer must be for the card dealt at that position of one of the caller's own rounds.
create policy "insert answers in own rounds" on public.play_answers for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.play_rounds r where r.id = round_id and r.user_id = auth.uid() and position < cardinality(r.card_ids) and r.card_ids[position + 1] = card_id));

-- Privileges. New Supabase projects give the API roles nothing by default. Signed-out visitors
-- get nothing; signed-in users get only the columns the app writes, narrowed by the policies above.
revoke all on all tables in schema public from anon, authenticated;
grant select on public.profiles, public.review_days to authenticated;
grant update (username) on public.profiles to authenticated;
grant select, delete on public.decks, public.cards to authenticated;
grant insert (title, description, is_public), update (title, description, is_public) on public.decks to authenticated;
grant insert (deck_id, question, answer, note, alternatives, subject, difficulty), update (question, answer, note, alternatives, subject, difficulty) on public.cards to authenticated;
grant select, delete, insert (card_id) on public.card_picks to authenticated;
grant select, insert, update, delete on public.deck_subscriptions, public.card_progress to authenticated;
grant select, insert (deck_id, reason) on public.deck_reports to authenticated;
grant select, delete, insert (card_ids, subjects, difficulties, timer, replay_of) on public.play_rounds to authenticated;
grant select, insert (round_id, position, card_id, result, given, helped, timed_out) on public.play_answers to authenticated;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.bank_counts(), public.delete_account(), public.play_history(integer), public.play_stats(), public.record_review(date), public.sample_cards(text[], smallint[], integer), public.similar_cards(text) to authenticated;

-- To add the built-in library, run supabase/seed/library.sql, then opentdb.sql, flags.sql and wikidata.sql.
