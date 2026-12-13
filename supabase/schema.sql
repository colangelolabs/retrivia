-- Retrivia schema. Paste into the Supabase SQL editor and run once.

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

-- Reviews per user per day, for streaks and the leaderboard.
create table public.review_days (
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  day date not null,
  reviews integer not null default 0,
  primary key (user_id, day)
);

-- Every new account gets a profile row.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end $$;
-- Only the trigger should run this; keep it off the public API.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.record_review(p_day date) returns void
language sql security invoker set search_path = public as $$
  insert into public.review_days (user_id, day, reviews) values (auth.uid(), p_day, 1)
  on conflict (user_id, day) do update set reviews = public.review_days.reviews + 1;
$$;

-- Top 20 by reviews in the last 7 days. Only people who chose a username appear.
create function public.weekly_leaderboard() returns table (username text, reviews bigint)
language sql security definer stable set search_path = public as $$
  select p.username, sum(r.reviews)::bigint as reviews
  from public.review_days r join public.profiles p on p.id = r.user_id
  where r.day > current_date - 7 and p.username is not null
  group by p.username order by reviews desc limit 20;
$$;
revoke execute on function public.weekly_leaderboard() from public, anon;
grant execute on function public.weekly_leaderboard() to authenticated;

alter table public.profiles enable row level security;
alter table public.decks enable row level security;
alter table public.cards enable row level security;
alter table public.deck_subscriptions enable row level security;
alter table public.card_progress enable row level security;
alter table public.review_days enable row level security;

create policy "profiles readable by signed-in users" on public.profiles for select to authenticated using (true);
create policy "update own profile" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy "read own or public decks" on public.decks for select to authenticated using (is_public or owner_id = auth.uid());
create policy "insert own decks" on public.decks for insert to authenticated with check (owner_id = auth.uid());
create policy "update own decks" on public.decks for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "delete own decks" on public.decks for delete to authenticated using (owner_id = auth.uid());

create policy "read cards of visible decks" on public.cards for select to authenticated
  using (exists (select 1 from public.decks d where d.id = deck_id and (d.is_public or d.owner_id = auth.uid())));
create policy "insert cards in own decks" on public.cards for insert to authenticated
  with check (exists (select 1 from public.decks d where d.id = deck_id and d.owner_id = auth.uid()));
create policy "update cards in own decks" on public.cards for update to authenticated
  using (exists (select 1 from public.decks d where d.id = deck_id and d.owner_id = auth.uid()));
create policy "delete cards in own decks" on public.cards for delete to authenticated
  using (exists (select 1 from public.decks d where d.id = deck_id and d.owner_id = auth.uid()));

create policy "own subscriptions" on public.deck_subscriptions for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own progress" on public.card_progress for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own review days" on public.review_days for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Table access. New Supabase projects give API roles no table privileges by default, so grant
-- signed-in users what the policies above then narrow down. Signed-out visitors get nothing.
revoke all on all tables in schema public from anon, authenticated;
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.decks, public.cards, public.deck_subscriptions, public.card_progress, public.review_days to authenticated;
revoke execute on function public.record_review(date) from public, anon;
grant execute on function public.record_review(date) to authenticated;
