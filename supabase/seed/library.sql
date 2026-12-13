-- The account that owns built-in library decks. It is banned from signing in.
insert into auth.users (id, email, banned_until) values ('00000000-0000-4000-8000-000000000001', 'library@retrivia.app', '2999-01-01') on conflict (id) do nothing;
update public.profiles set username = 'Retrivia' where id = '00000000-0000-4000-8000-000000000001';
