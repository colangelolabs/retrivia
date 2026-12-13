-- Checks that the deck quota trigger takes its advisory lock, which rls.sql cannot: it runs in one
-- session. Run it by hand after changing how the quota triggers lock, in two tabs of the Supabase
-- SQL editor. Each part inserts one deck for the same profile (the oldest one, other than the
-- library, with fewer than 50 decks) inside one do block that ends by raising an error on purpose,
-- so nothing is kept however the editor sends it. The error is the result. Triggers fire for the
-- editor's role, so row-level security plays no part.
--   1. Paste PART 1 in the first tab and run it. It ends with an error after 20 seconds.
--   2. Within 20 seconds, paste PART 2 in the second tab and run it.
-- Read the number in part 2's error message, "seconds_waited":
--   1 or more: the second insert waited for the first to finish (about 20 minus the seconds you
--   took to start part 2), so the lock works.
--   under 1: the lock is missing only if part 1 was still running when part 2 started; otherwise
--   run both again.
-- Either part also stops with an error if no such profile exists. The check covers the deck
-- trigger only.

-- PART 1 (first tab)
do $$ begin
  insert into public.decks (owner_id, title)
  select p.id, 'lock check' from public.profiles p
  where p.id <> '00000000-0000-4000-8000-000000000001'
    and (select count(*) from public.decks d where d.owner_id = p.id) < 50
  order by p.created_at, p.id limit 1;
  if not found then raise exception 'No non-library profile with room for a deck'; end if;
  perform pg_sleep(20);
  raise exception 'Part 1 finished after 20 seconds; nothing was kept';
end $$;

-- PART 2 (second tab, started while part 1 is still sleeping)
do $$ declare t0 timestamptz := clock_timestamp(); begin
  insert into public.decks (owner_id, title)
  select p.id, 'lock check' from public.profiles p
  where p.id <> '00000000-0000-4000-8000-000000000001'
    and (select count(*) from public.decks d where d.owner_id = p.id) < 50
  order by p.created_at, p.id limit 1;
  if not found then raise exception 'No non-library profile with room for a deck'; end if;
  raise exception 'seconds_waited: %', round(extract(epoch from clock_timestamp() - t0)::numeric, 1);
end $$;
