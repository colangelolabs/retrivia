-- Checks who can get into a hosted game, as signed-in and signed-out test visitors. Run in the
-- Supabase SQL editor. It always ends with an error on purpose, which rolls back everything it
-- created: "GAMES TEST PASSED ..." means every check held; any other error is a real failure.
do $$
declare a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); r jsonb; host jsonb; ann jsonb; ben jsonb; n int; ok boolean; m uuid; mb uuid; t text; f text;
begin
  insert into auth.users (id, email) values (a, 'games-a@test.invalid'), (b, 'games-b@test.invalid');
  delete from public.game_code_tries;
  insert into public.game_packs (id, title, questions, host_id) values ('test-open', 'Open', '[]', null), ('test-private', 'Private', '[]', a);
  insert into public.game_media (pack_id, mime, data) values ('test-private', 'image/webp', 'AAAA') returning id into m;

  -- A starts a game with a chosen code.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  if public.start_game('abc') ->> 'problem' is distinct from 'code' then raise exception 'FAIL: a short code was accepted'; end if;
  if public.start_game(null) ->> 'problem' is distinct from 'code' then raise exception 'FAIL: an empty code was accepted'; end if;
  host := public.start_game('PARTY27');
  if host ->> 'channel' is null or host ->> 'seat' is null then raise exception 'FAIL: A could not start a game: %', host; end if;
  select count(*) into n from public.game_packs where id like 'test-%';  if n <> 2 then raise exception 'FAIL: A sees % packs, not 2', n; end if;
  foreach t in array array['games', 'game_seats', 'game_code_tries'] loop
    begin execute format('select count(*) from public.%I', t); ok := false; exception when insufficient_privilege then ok := true; end;
    if not ok then raise exception 'FAIL: a signed-in user read %', t; end if;
  end loop;

  -- A can fill A's own pack, but not one for everyone, nor add a pack, nor read a picture outside a game.
  update public.game_packs set questions = '[{"id": "x"}]' where id = 'test-private';  get diagnostics n = row_count; if n <> 1 then raise exception 'FAIL: A could not fill A''s pack'; end if;
  update public.game_packs set questions = '[]' where id = 'test-open';  get diagnostics n = row_count; if n <> 0 then raise exception 'FAIL: A changed a pack for everyone'; end if;
  insert into public.game_media (id, pack_id, mime, data) values (gen_random_uuid(), 'test-private', 'audio/mpeg', 'BBBB') returning id into mb;
  delete from public.game_media where id = mb;  get diagnostics n = row_count; if n <> 1 then raise exception 'FAIL: A could not delete a sound'; end if;
  begin insert into public.game_media (id, pack_id, mime, data) values (gen_random_uuid(), 'test-open', 'audio/mpeg', 'BBBB'); ok := false; exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAIL: A added to a pack for everyone'; end if;
  begin insert into public.game_packs (id, title, questions) values ('test-new', 'New', '[]'); ok := false; exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAIL: A added a pack'; end if;
  begin perform data from public.game_media; ok := false; exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAIL: A read a picture outside a game'; end if;

  -- B cannot use A's private pack, take A's code, or run A's game.
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.game_packs where id like 'test-%';  if n <> 1 then raise exception 'FAIL: B sees % packs, not 1', n; end if;
  update public.game_packs set questions = '[]' where id = 'test-private';  get diagnostics n = row_count; if n <> 0 then raise exception 'FAIL: B changed A''s pack'; end if;
  delete from public.game_media where pack_id = 'test-private';  get diagnostics n = row_count; if n <> 0 then raise exception 'FAIL: B deleted A''s pictures'; end if;
  select count(id) into n from public.game_media where pack_id = 'test-private';  if n <> 0 then raise exception 'FAIL: B sees A''s pictures'; end if;
  if public.start_game('PARTY27') ->> 'problem' is distinct from 'taken' then raise exception 'FAIL: B took A''s code'; end if;
  perform public.lock_game(true); perform public.end_game();
  if public.remove_from_game((host ->> 'player')::uuid) is not null then raise exception 'FAIL: B removed someone from A''s game'; end if;
  if public.game_channel((host ->> 'seat')::uuid)::text is distinct from host ->> 'channel' then raise exception 'FAIL: B changed A''s game'; end if;
  for i in 1..25 loop r := public.start_game('PARTY27'); end loop;
  if r ->> 'problem' is distinct from 'wait' then raise exception 'FAIL: B could go on trying codes by starting games'; end if;

  -- Signed-out visitors: nothing but the three functions.
  reset role;
  perform set_config('request.jwt.claims', '{"role": "anon"}', true);
  perform set_config('request.headers', '{"x-forwarded-for": "203.0.113.5, 10.0.0.1"}', true);
  set local role anon;
  foreach t in array array['games', 'game_seats', 'game_code_tries', 'game_packs', 'game_media', 'decks', 'cards', 'profiles'] loop
    begin execute format('select count(*) from public.%I', t); ok := false; exception when insufficient_privilege then ok := true; end;
    if not ok then raise exception 'FAIL: a signed-out visitor read %', t; end if;
  end loop;
  foreach f in array array['start_game(''QQQQ'')', 'lock_game(true)', 'end_game()', 'remove_from_game(gen_random_uuid())', 'game_code_allowed(''x'')', 'game_caller()'] loop
    begin execute 'select public.' || f; ok := false; exception when insufficient_privilege then ok := true; end;
    if not ok then raise exception 'FAIL: a signed-out visitor called %', f; end if;
  end loop;
  reset role;
  select string_agg(p.proname, ', ' order by p.proname) into t from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')
    and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e');
  if t is distinct from 'game_channel, join_game, read_game_media' then raise exception 'FAIL: signed-out visitors may call: %', t; end if;
  set local role anon;

  -- The right code opens the door, a wrong one does not.
  if public.join_game('PARTY28') ->> 'problem' is distinct from 'code' then raise exception 'FAIL: a wrong code was not refused'; end if;
  if public.join_game(null) ->> 'problem' is distinct from 'code' then raise exception 'FAIL: no code was not refused'; end if;
  ann := public.join_game('PARTY27'); ben := public.join_game('PARTY27');
  if ann ->> 'channel' is distinct from host ->> 'channel' or ann ->> 'seat' = ben ->> 'seat' then raise exception 'FAIL: joining: % %', ann, ben; end if;
  if public.read_game_media((ann ->> 'seat')::uuid, m) is distinct from 'data:image/webp;base64,AAAA' then raise exception 'FAIL: a player could not read a picture'; end if;
  if public.read_game_media(gen_random_uuid(), m) is not null then raise exception 'FAIL: a picture was read from outside a game'; end if;

  -- Removing Ben moves the game: Ann can follow, Ben cannot.
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  t := public.remove_from_game((ben ->> 'player')::uuid)::text;
  if t = host ->> 'channel' then raise exception 'FAIL: the game kept its channel after a removal'; end if;
  perform public.lock_game(true);
  reset role;
  perform set_config('request.jwt.claims', '{"role": "anon"}', true);
  set local role anon;
  if public.game_channel((ann ->> 'seat')::uuid)::text is distinct from t then raise exception 'FAIL: Ann lost her seat'; end if;
  if public.game_channel((ben ->> 'seat')::uuid) is not null then raise exception 'FAIL: Ben kept his seat'; end if;
  if public.read_game_media((ben ->> 'seat')::uuid, m) is not null then raise exception 'FAIL: Ben read a picture after being removed'; end if;
  if public.join_game('PARTY27') ->> 'problem' is distinct from 'locked' then raise exception 'FAIL: a locked game let someone in'; end if;
  reset role;
  update public.games set locked = false where host_id = a;
  set local role anon;

  -- After 20 wrong codes even the right one is refused from there, and still works from elsewhere.
  for i in 1..25 loop r := public.join_game('WRONG' || i); end loop;
  if r ->> 'problem' is distinct from 'wait' then raise exception 'FAIL: guessing was not stopped'; end if;
  if public.join_game('PARTY27') ->> 'problem' is distinct from 'wait' then raise exception 'FAIL: the right code worked after too many wrong ones'; end if;
  perform set_config('request.headers', '{"x-forwarded-for": "2001:db8:1:2:3::4"}', true);
  if public.join_game('PARTY27') ->> 'seat' is null then raise exception 'FAIL: someone else was kept out'; end if;
  perform set_config('request.headers', '{"cf-connecting-ip": "203.0.113.5", "x-forwarded-for": "198.51.100.9"}', true);
  if public.join_game('PARTY27') ->> 'problem' is distinct from 'wait' then raise exception 'FAIL: a made-up forwarded address got round the limit'; end if;
  -- Addresses in one home network count together, and 300 wrong codes in all stop everyone.
  for i in 1..20 loop perform set_config('request.headers', json_build_object('x-forwarded-for', '2001:db8:9:9::' || i)::text, true); r := public.join_game('NOPE' || i); end loop;
  perform set_config('request.headers', '{"x-forwarded-for": "2001:db8:9:9::ffff"}', true);
  if public.join_game('PARTY27') ->> 'problem' is distinct from 'wait' then raise exception 'FAIL: one network was counted as many'; end if;
  for i in 1..300 loop perform set_config('request.headers', json_build_object('x-forwarded-for', '192.0.' || i / 250 || '.' || i % 250)::text, true); r := public.join_game('NOPE' || i); end loop;
  perform set_config('request.headers', '{"x-forwarded-for": "198.51.100.77"}', true);
  if public.join_game('PARTY27') ->> 'problem' is distinct from 'wait' then raise exception 'FAIL: guessing from many addresses was not stopped'; end if;

  -- The code dies with the game.
  reset role;
  delete from public.game_code_tries;
  update public.games set expires_at = now() - interval '1 second' where host_id = a;
  set local role anon;
  if public.join_game('PARTY27') ->> 'problem' is distinct from 'code' or public.game_channel((ann ->> 'seat')::uuid) is not null then raise exception 'FAIL: an expired game let someone in'; end if;
  reset role;
  update public.games set expires_at = now() + interval '1 hour' where host_id = a;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.end_game();
  reset role;
  select count(*) into n from public.games where host_id = a;  if n <> 0 then raise exception 'FAIL: the game outlived its end'; end if;
  select count(*) into n from public.game_seats where seat in ((ann ->> 'seat')::uuid, (host ->> 'seat')::uuid);  if n <> 0 then raise exception 'FAIL: seats outlived the game'; end if;

  raise exception 'GAMES TEST PASSED (everything rolled back)';
end $$;
