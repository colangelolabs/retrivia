-- Retrivia schema. Paste into the Supabase SQL editor and run once on a new project.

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
  alternatives text[] not null default '{}'
    check (coalesce(array_length(alternatives, 1), 0) <= 10 and char_length(array_to_string(alternatives, '')) <= 600),
  created_at timestamptz not null default now()
);
create index cards_deck_idx on public.cards (deck_id);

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

-- Quotas, so one account cannot fill the database.
create function public.enforce_deck_quota() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.decks where owner_id = new.owner_id) >= 50 then
    raise exception 'Deck limit reached (50 decks per account)';
  end if;
  return new;
end $$;
create trigger decks_quota before insert on public.decks for each row execute function public.enforce_deck_quota();

create function public.enforce_card_quota() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.cards where deck_id = new.deck_id) >= 500 then
    raise exception 'Card limit reached (500 cards per deck)';
  end if;
  return new;
end $$;
create trigger cards_quota before insert on public.cards for each row execute function public.enforce_card_quota();

create function public.enforce_subscription_quota() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.deck_subscriptions where user_id = new.user_id) >= 100 then
    raise exception 'You can study at most 100 shared decks';
  end if;
  return new;
end $$;
create trigger subscriptions_quota before insert on public.deck_subscriptions for each row execute function public.enforce_subscription_quota();

-- Row-level security: who may see or change which rows.
alter table public.profiles enable row level security;
alter table public.decks enable row level security;
alter table public.cards enable row level security;
alter table public.deck_subscriptions enable row level security;
alter table public.card_progress enable row level security;
alter table public.review_days enable row level security;
alter table public.deck_reports enable row level security;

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

-- Privileges. New Supabase projects give the API roles nothing by default. Signed-out visitors
-- get nothing; signed-in users get only the columns the app writes, narrowed by the policies above.
revoke all on all tables in schema public from anon, authenticated;
grant select on public.profiles, public.review_days to authenticated;
grant update (username) on public.profiles to authenticated;
grant select, delete on public.decks, public.cards to authenticated;
grant insert (title, description, is_public), update (title, description, is_public) on public.decks to authenticated;
grant insert (deck_id, question, answer, note, alternatives), update (question, answer, note, alternatives) on public.cards to authenticated;
grant select, insert, update, delete on public.deck_subscriptions, public.card_progress to authenticated;
grant select, insert (deck_id, reason) on public.deck_reports to authenticated;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.record_review(date), public.weekly_leaderboard() to authenticated;
