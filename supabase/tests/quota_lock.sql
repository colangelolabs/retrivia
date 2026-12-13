-- Checks that the quota triggers take their advisory lock, which rls.sql cannot: it runs in one
-- session. Run it by hand after changing a quota trigger, in two tabs of the Supabase SQL editor.
-- Each part inserts one deck for the same profile (the oldest one, other than the library, with
-- fewer than 50 decks) and rolls back, so nothing is left behind. Triggers fire for the editor's
-- role, so row-level security plays no part.
--   1. Paste PART 1 in the first tab and run it.
--   2. Within 20 seconds, paste PART 2 in the second tab and run it.
-- Read the number part 2 returns, "seconds_waited":
--   1 or more: the second insert waited for the first to finish (about 20 minus the seconds you
--   took to start part 2), so the lock works.
--   under 1: it did not wait, so the deck quota trigger takes no lock.
-- Both parts stop with an error if no such profile exists. The check covers the deck trigger only.

-- PART 1 (first tab)
begin;
do $$ begin
  insert into public.decks (owner_id, title)
  select p.id, 'lock check' from public.profiles p
  where p.id <> '00000000-0000-4000-8000-000000000001'
    and (select count(*) from public.decks d where d.owner_id = p.id) < 50
  order by p.created_at, p.id limit 1;
  if not found then raise exception 'No non-library profile with room for a deck'; end if;
end $$;
select pg_sleep(20);
rollback;

-- PART 2 (second tab, started while part 1 is still sleeping)
begin;
select set_config('quota_lock.t0', clock_timestamp()::text, true);
do $$ begin
  insert into public.decks (owner_id, title)
  select p.id, 'lock check' from public.profiles p
  where p.id <> '00000000-0000-4000-8000-000000000001'
    and (select count(*) from public.decks d where d.owner_id = p.id) < 50
  order by p.created_at, p.id limit 1;
  if not found then raise exception 'No non-library profile with room for a deck'; end if;
end $$;
select round(extract(epoch from clock_timestamp() - current_setting('quota_lock.t0')::timestamptz)::numeric, 1)
  as seconds_waited;
rollback;
