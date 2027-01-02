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

-- Reviews per user per day, for streaks and the leaderboard. Written only by record_review().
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

-- Questions people send in for the bank. Nothing joins the bank until a reviewer approves it with
-- review_question(), which copies it into a library deck.
create table public.question_submissions (
  id uuid primary key default gen_random_uuid(),
  submitter_id uuid not null default auth.uid() references public.profiles on delete cascade,
  question text not null check (char_length(question) between 1 and 500),
  answer text not null check (char_length(answer) between 1 and 300),
  alternatives text[] not null default '{}'
    check (case when coalesce(array_ndims(alternatives), 1) = 1
      then cardinality(alternatives) <= 10 and array_position(alternatives, null::text) is null and char_length(array_to_string(alternatives, '')) <= 600
      else false end),
  subject text not null default 'general' check (subject in ('general','geography','history','science','technology','math','literature','arts','music','film-tv','games','sports','pop-culture','society','mythology')),
  difficulty smallint not null default 2 check (difficulty between 1 and 3),
  status text not null default 'waiting' check (status in ('waiting', 'approved', 'declined')),
  -- The card it became, if it was approved.
  card_id uuid references public.cards on delete set null,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create index question_submissions_status_idx on public.question_submissions (status, created_at);
create index question_submissions_submitter_idx on public.question_submissions (submitter_id);

-- Who may approve sent questions. The operator adds rows in the dashboard; nobody can add one through the app.
create table public.reviewers (
  user_id uuid primary key references public.profiles on delete cascade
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

-- Top 20 by reviews in the last 7 days. Only people who chose a username appear.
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

-- At most 20 questions waiting and 50 sent in a day from one account.
create function public.enforce_submission_quota() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('quota:user:' || new.submitter_id::text, 0));
  if (select count(*) from public.question_submissions where submitter_id = new.submitter_id and status = 'waiting') >= 20 then
    raise exception 'You have 20 questions waiting. Send more once some have been checked.';
  end if;
  if (select count(*) from public.question_submissions where submitter_id = new.submitter_id and created_at > now() - interval '1 day') >= 50 then
    raise exception 'You can send at most 50 questions a day';
  end if;
  return new;
end $$;
create trigger submissions_quota before insert on public.question_submissions for each row execute function public.enforce_submission_quota();

-- A reviewer approves or declines a sent question, worded as they give it. Approving adds it to the
-- bank, in a library deck of its own. It is security definer because nobody signed in holds rights on
-- library decks or may change a submission; it first checks that the caller is a reviewer.
create function public.review_question(p_id uuid, p_approve boolean, p_question text, p_answer text, p_alternatives text[], p_subject text, p_difficulty smallint) returns void
language plpgsql security definer set search_path = public as $$
declare library constant uuid := '00000000-0000-4000-8000-000000000001'; deck uuid; card uuid;
begin
  if not exists (select 1 from public.reviewers where user_id = auth.uid()) then raise exception 'Only a reviewer can do that'; end if;
  -- One review at a time, so two cannot add the same question or make the deck twice.
  perform pg_advisory_xact_lock(hashtextextended('review', 0));
  perform 1 from public.question_submissions where id = p_id and status = 'waiting';
  if not found then raise exception 'That question has already been checked'; end if;
  if p_approve then
    if exists (select 1 from public.cards c join public.decks d on d.id = c.deck_id
               where d.is_library and lower(btrim(c.question)) = lower(btrim(p_question))) then
      raise exception 'That question is already in the bank';
    end if;
    select id into deck from public.decks where owner_id = library and title = 'Sent in by players';
    if deck is null then
      insert into public.decks (owner_id, title, description, is_public, is_library)
      values (library, 'Sent in by players', 'Questions people sent in, checked before they were added.', true, true)
      returning id into deck;
    end if;
    insert into public.cards (deck_id, question, answer, alternatives, subject, difficulty, source)
    values (deck, btrim(p_question), btrim(p_answer), coalesce(p_alternatives, '{}'), p_subject, p_difficulty, 'sent-in')
    returning id into card;
  end if;
  update public.question_submissions set status = case when p_approve then 'approved' else 'declined' end, card_id = card, reviewed_at = now() where id = p_id;
end $$;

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

-- The question bank is every card in a public deck. These three functions run with the caller's
-- own access, so they can never return a card the caller could not read directly.

-- Random questions, filtered by subject and difficulty. Empty filters mean "any". Questions are
-- dealt out one subject at a time, so a subject with many questions does not dominate a mixed round.
create function public.sample_cards(p_subjects text[], p_difficulties smallint[], p_count integer) returns setof public.cards
language sql volatile security invoker set search_path = public as $$
  select c.* from public.cards c
  join (
    select c2.id, row_number() over (partition by c2.subject order by random()) as turn
    from public.cards c2 join public.decks d on d.id = c2.deck_id
    where d.is_public and not d.hidden_by_admin
      and (coalesce(cardinality(p_subjects), 0) = 0 or c2.subject = any (p_subjects))
      and (coalesce(cardinality(p_difficulties), 0) = 0 or c2.difficulty = any (p_difficulties))
  ) pick on pick.id = c.id
  order by pick.turn, random() limit least(greatest(p_count, 1), 50);
$$;

create function public.bank_counts() returns table (subject text, difficulty smallint, questions bigint)
language sql stable security invoker set search_path = public as $$
  select c.subject, c.difficulty, count(*) from public.cards c join public.decks d on d.id = c.deck_id
  where d.is_public and not d.hidden_by_admin group by 1, 2;
$$;

-- Existing questions worded like the one being typed, for the duplicate check on the Add tab.
create function public.similar_cards(p_question text) returns table (id uuid, deck_id uuid, question text, answer text, subject text, difficulty smallint, deck_title text, score real)
language sql stable security invoker set search_path = public, extensions as $$
  select c.id, c.deck_id, c.question, c.answer, c.subject, c.difficulty, d.title, similarity(c.question, p_question) as score
  from public.cards c join public.decks d on d.id = c.deck_id
  where c.question % p_question
  order by score desc limit 5;
$$;

-- Hosted buzzer games. The host's device runs the game and talks to the players over a Realtime
-- channel. The database holds who may enter: a code the host chose, and a channel name nobody can
-- guess, handed out only for the right code. Nobody can read these tables directly.
create table public.games (
  id uuid primary key default gen_random_uuid(),
  -- One game at a time for each host.
  host_id uuid not null unique references auth.users on delete cascade,
  code text not null unique check (code ~ '^[A-Z0-9]{4,12}$'),
  channel uuid not null default gen_random_uuid(),
  locked boolean not null default false,
  expires_at timestamptz not null default now() + interval '12 hours'
);

-- A device let into a game. `seat` is its secret; `player` is the id the others know it by.
create table public.game_seats (
  seat uuid primary key default gen_random_uuid(),
  player uuid not null default gen_random_uuid(),
  game_id uuid not null references public.games on delete cascade
);
create index game_seats_game_idx on public.game_seats (game_id);

-- Codes tried in the last ten minutes, to stop guessing. `source` is a hash of a network address, or a user.
create table public.game_code_tries (
  source text not null,
  at timestamptz not null default now()
);
create index game_code_tries_idx on public.game_code_tries (at, source);

-- Sets of questions made for hosted games, which may have pictures and sounds. `questions` is an array of
-- objects with id, row, level, text, answer, also, note, picture, pictureAlt, sound and credit.
create table public.game_packs (
  id text primary key check (id ~ '^[a-z0-9-]{1,40}$'),
  title text not null check (char_length(title) between 1 and 40),
  description text not null default '' check (char_length(description) <= 300),
  -- The one account that may use the pack, or null for everyone signed in.
  host_id uuid references auth.users on delete cascade,
  questions jsonb not null check (jsonb_typeof(questions) = 'array')
);

-- A pack's pictures and sounds, base64. Read one at a time through read_game_media(), from inside a game.
create table public.game_media (
  id uuid primary key default gen_random_uuid(),
  pack_id text not null references public.game_packs on delete cascade,
  mime text not null check (mime in ('image/webp', 'image/jpeg', 'image/png', 'audio/mpeg')),
  data text not null check (char_length(data) <= 700000)
);
create index game_media_pack_idx on public.game_media (pack_id);

-- Counts a try at a code and says whether another is allowed: 20 in ten minutes from one source, and 300
-- wrong codes from everywhere. The lock makes parallel requests count one after the other.
create function public.game_code_allowed(p_source text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext('game codes'));
  delete from public.game_code_tries where at < now() - interval '10 minutes';
  return (select count(*) from public.game_code_tries where source = p_source) < 20
    and (p_source like 'user:%' or (select count(*) from public.game_code_tries where source not like 'user:%') < 300);
end $$;

-- The network a signed-out request came from, hashed. A home's IPv6 addresses count as one.
create function public.game_caller() returns text
language plpgsql stable set search_path = '' as $$
declare h json := nullif(current_setting('request.headers', true), '')::json; ip inet;
begin
  ip := trim(coalesce(h ->> 'cf-connecting-ip', split_part(h ->> 'x-forwarded-for', ',', 1)))::inet;
  if family(ip) = 6 then ip := network(set_masklen(ip, 64)); end if;
  return coalesce(encode(sha256(convert_to(ip::text, 'UTF8')), 'hex'), 'unknown');
exception when others then return 'unknown';
end $$;

-- Starts a game with the host's own code, ending any game they had. A code in use is not told apart by
-- an error, because every try is counted: a host could otherwise look for other people's codes.
create function public.start_game(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); g public.games; s public.game_seats;
begin
  if me is null then raise exception 'Sign in to start a game.'; end if;
  if p_code !~ '^[A-Z0-9]{4,12}$' or p_code is null then return '{"problem": "code"}'; end if;
  if not public.game_code_allowed('user:' || me) then return '{"problem": "wait"}'; end if;
  insert into public.game_code_tries (source) values ('user:' || me);
  delete from public.games where expires_at < now() or host_id = me;
  insert into public.games (host_id, code) values (me, p_code) on conflict (code) do nothing returning * into g;
  if g.id is null then return '{"problem": "taken"}'; end if;
  insert into public.game_seats (game_id) values (g.id) returning * into s;
  return jsonb_build_object('channel', g.channel, 'seat', s.seat, 'player', s.player);
end $$;

-- Lets a device in for the right code. Open to signed-out visitors, so it says nothing else about any game.
create function public.join_game(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare caller text := public.game_caller(); g public.games; s public.game_seats;
begin
  if not public.game_code_allowed(caller) then return '{"problem": "wait"}'; end if;
  select * into g from public.games where code = p_code and expires_at > now();
  if g.id is null or g.locked then
    insert into public.game_code_tries (source) values (caller);
    return case when g.id is null then '{"problem": "code"}' else '{"problem": "locked"}' end::jsonb;
  end if;
  if (select count(*) from public.game_seats where game_id = g.id) >= 40 then return '{"problem": "full"}'; end if;
  insert into public.game_seats (game_id) values (g.id) returning * into s;
  return jsonb_build_object('channel', g.channel, 'seat', s.seat, 'player', s.player);
end $$;

-- The channel a seat is good for, or null once the player is removed or the game is over.
create function public.game_channel(p_seat uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select g.channel from public.game_seats s join public.games g on g.id = s.game_id where s.seat = p_seat and g.expires_at > now();
$$;

-- The rest act only on the caller's own game.

-- Takes a player's seat away and moves the game to a new channel, which the removed device never learns.
create function public.remove_from_game(p_player uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare to_channel uuid;
begin
  delete from public.game_seats s using public.games g where g.id = s.game_id and g.host_id = auth.uid() and s.player = p_player;
  update public.games set channel = gen_random_uuid() where host_id = auth.uid() returning channel into to_channel;
  return to_channel;
end $$;

create function public.lock_game(p_locked boolean) returns void
language sql security definer set search_path = '' as $$
  update public.games set locked = p_locked where host_id = auth.uid();
$$;

create function public.end_game() returns void
language sql security definer set search_path = '' as $$
  delete from public.games where host_id = auth.uid();
$$;

-- One picture or sound as a data address, for a device with a seat in a game that is running.
create function public.read_game_media(p_seat uuid, p_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select 'data:' || m.mime || ';base64,' || m.data from public.game_media m where m.id = p_id and public.game_channel(p_seat) is not null;
$$;

alter table public.games enable row level security;
alter table public.game_seats enable row level security;
alter table public.game_code_tries enable row level security;
alter table public.game_packs enable row level security;
alter table public.game_media enable row level security;
create policy "read packs for everyone or oneself" on public.game_packs for select to authenticated using (host_id is null or host_id = auth.uid());
-- The operator adds a pack's row, with the account it is for. That account can then fill it, and nobody can add another.
create policy "fill own pack" on public.game_packs for update to authenticated using (host_id = auth.uid()) with check (host_id = auth.uid());
create policy "own pack media" on public.game_media for all to authenticated
  using (exists (select 1 from public.game_packs p where p.id = pack_id and p.host_id = auth.uid()))
  with check (exists (select 1 from public.game_packs p where p.id = pack_id and p.host_id = auth.uid()));

alter table public.question_submissions enable row level security;
alter table public.reviewers enable row level security;
create policy "read own reviewer row" on public.reviewers for select to authenticated using (user_id = auth.uid());
create policy "send questions" on public.question_submissions for insert to authenticated with check (submitter_id = auth.uid());
create policy "read own submissions, or all as a reviewer" on public.question_submissions for select to authenticated
  using (submitter_id = auth.uid() or exists (select 1 from public.reviewers r where r.user_id = auth.uid()));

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
-- can call the three functions that let them into a hosted game, and get nothing else; signed-in users get only the columns the app writes, narrowed by the policies above.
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
grant select on public.reviewers to authenticated;
grant select, insert (question, answer, alternatives, subject, difficulty) on public.question_submissions to authenticated;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.bank_counts(), public.delete_account(), public.play_history(integer), public.play_stats(), public.record_review(date), public.sample_cards(text[], smallint[], integer), public.similar_cards(text), public.weekly_leaderboard() to authenticated;
grant execute on function public.review_question(uuid, boolean, text, text, text[], text, smallint) to authenticated;
grant select (id, title, description, questions, host_id), update (questions) on public.game_packs to authenticated;
grant select (id, pack_id), insert (id, pack_id, mime, data), delete on public.game_media to authenticated;
grant execute on function public.start_game(text), public.remove_from_game(uuid), public.lock_game(boolean), public.end_game() to authenticated;
-- The only functions a signed-out visitor may call.
grant execute on function public.join_game(text), public.game_channel(uuid), public.read_game_media(uuid, uuid) to anon, authenticated;

-- To add the built-in library, run supabase/seed/library.sql, then opentdb.sql, flags.sql and wikidata.sql.
