-- Checks the access rules as two signed-in users. Run in the Supabase SQL editor.
-- It always ends with an error on purpose, which rolls back everything it created:
--   "RLS TEST PASSED ..." means every check held; any other error is a real failure.
do $$
declare a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); d uuid; c uuid; pub uuid; bd uuid; bc uuid; r uuid; n int; ok boolean; cn text;
begin
  insert into auth.users (id, email) values (a, 'rls-a@test.invalid'), (b, 'rls-b@test.invalid');

  -- User A creates a private deck with one card, reviews it, and a public deck.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into public.decks (title) values ('private deck') returning id into d;
  insert into public.cards (deck_id, question, answer) values (d, 'q', 'a') returning id into c;
  insert into public.card_progress (card_id, due) values (c, now());
  insert into public.decks (title, is_public) values ('public deck', true) returning id into pub;
  perform public.record_review(current_date);
  perform public.record_review(current_date); -- within a second: must not count
  select reviews into n from public.review_days where user_id = a;
  if n <> 1 then raise exception 'FAIL throttle: reviews=%', n; end if;
  begin perform public.record_review(current_date - 30); ok := false; exception when others then ok := true; end;
  if not ok then raise exception 'FAIL: review recorded for a day far in the past'; end if;
  begin insert into public.review_days (day, reviews) values (current_date, 9999); ok := false; exception when others then ok := true; end;
  if not ok then raise exception 'FAIL: user wrote review counts directly'; end if;
  begin update public.decks set hidden_by_admin = false where id = d; ok := false; exception when others then ok := true; end;
  if not ok then raise exception 'FAIL: user changed hidden_by_admin'; end if;
  -- A plays a round: the answer must be for the card dealt, and its subject comes from the card.
  insert into public.play_rounds (card_ids) values (array[c]) returning id into r;
  insert into public.play_answers (round_id, position, card_id, result) values (r, 0, c, 'right');
  select count(*) into n from public.play_stats() where subject = 'general' and correct = 1;
  if n <> 1 then raise exception 'FAIL: A''s answer is missing from play_stats'; end if;
  begin insert into public.play_answers (round_id, position, card_id, result, subject) values (r, 0, c, 'right', 'math'); ok := false; exception when others then ok := true; end;
  if not ok then raise exception 'FAIL: user set an answer''s subject'; end if;
  begin update public.play_answers set result = 'wrong' where round_id = r; ok := false; exception when others then ok := true; end;
  if not ok then raise exception 'FAIL: user rewrote a recorded answer'; end if;
  update public.profiles set username = 'rls_user_a' where id = a;

  -- A card's alternatives: one dimension, at most 10 strings, none null, 600 characters in all.
  -- Each refusal must be the cards_alternatives_check violation; any other error fails the script.
  insert into public.cards (deck_id, question, answer, alternatives) values (d, 'q', 'a', '{}');
  insert into public.cards (deck_id, question, answer, alternatives) values (d, 'q', 'a', array['one']);
  insert into public.cards (deck_id, question, answer, alternatives) values (d, 'q', 'a', array_fill(repeat('x', 60), array[10]));
  update public.cards set alternatives = array['x', 'y'] where id = c;  get diagnostics n = row_count; if n <> 1 then raise exception 'FAIL: A could not update alternatives on their own card'; end if;
  begin insert into public.cards (deck_id, question, answer, alternatives) values (d, 'q', 'a', '{NULL}'); ok := false;
  exception when check_violation then get stacked diagnostics cn = constraint_name; ok := cn = 'cards_alternatives_check'; end;
  if not ok then raise exception 'FAIL: alternatives with a null element were stored'; end if;
  begin insert into public.cards (deck_id, question, answer, alternatives) values (d, 'q', 'a', '{{a,b},{c,d}}'); ok := false;
  exception when check_violation then get stacked diagnostics cn = constraint_name; ok := cn = 'cards_alternatives_check'; end;
  if not ok then raise exception 'FAIL: nested alternatives were stored'; end if;
  begin insert into public.cards (deck_id, question, answer, alternatives) values (d, 'q', 'a', array_fill('x'::text, array[11])); ok := false;
  exception when check_violation then get stacked diagnostics cn = constraint_name; ok := cn = 'cards_alternatives_check'; end;
  if not ok then raise exception 'FAIL: 11 alternatives were stored'; end if;
  begin insert into public.cards (deck_id, question, answer, alternatives) values (d, 'q', 'a', array[repeat('x', 601)]); ok := false;
  exception when check_violation then get stacked diagnostics cn = constraint_name; ok := cn = 'cards_alternatives_check'; end;
  if not ok then raise exception 'FAIL: alternatives over 600 characters were stored'; end if;
  begin update public.cards set alternatives = array['x', null, 'y']::text[] where id = c; ok := false;
  exception when check_violation then get stacked diagnostics cn = constraint_name; ok := cn = 'cards_alternatives_check'; end;
  if not ok then raise exception 'FAIL: alternatives updated to include a null element'; end if;

  -- User B must not see or touch A's private data.
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.decks where id = d;            if n <> 0 then raise exception 'FAIL: B sees A''s private deck'; end if;
  select count(*) into n from public.cards where id = c;            if n <> 0 then raise exception 'FAIL: B sees A''s private card'; end if;
  select count(*) into n from public.card_progress;                 if n <> 0 then raise exception 'FAIL: B sees A''s progress'; end if;
  select count(*) into n from public.review_days;                   if n <> 0 then raise exception 'FAIL: B sees A''s review days'; end if;
  select count(*) into n from public.play_rounds;                   if n <> 0 then raise exception 'FAIL: B sees A''s rounds'; end if;
  select count(*) into n from public.play_answers;                  if n <> 0 then raise exception 'FAIL: B sees A''s answers'; end if;
  select count(*) into n from public.play_history(50);              if n <> 0 then raise exception 'FAIL: B sees A''s history'; end if;
  begin insert into public.play_answers (round_id, position, card_id, result) values (r, 0, c, 'right'); ok := false; exception when others then ok := true; end;
  if not ok then raise exception 'FAIL: B answered in A''s round'; end if;
  begin insert into public.play_rounds (card_ids, replay_of) values (array[c], r); ok := false; exception when others then ok := true; end;
  if not ok then raise exception 'FAIL: B replayed A''s round'; end if;
  select count(*) into n from public.decks where id = pub;          if n <> 1 then raise exception 'FAIL: B cannot see the public deck'; end if;
  update public.decks set title = 'hacked' where id in (d, pub);    get diagnostics n = row_count; if n <> 0 then raise exception 'FAIL: B edited A''s deck'; end if;
  delete from public.decks where id in (d, pub);                    get diagnostics n = row_count; if n <> 0 then raise exception 'FAIL: B deleted A''s deck'; end if;
  update public.cards set answer = 'hacked' where id = c;           get diagnostics n = row_count; if n <> 0 then raise exception 'FAIL: B edited A''s card'; end if;
  update public.profiles set username = 'hacked_a' where id = a;    get diagnostics n = row_count; if n <> 0 then raise exception 'FAIL: B renamed A'; end if;
  begin insert into public.cards (deck_id, question, answer) values (pub, 'q', 'a'); ok := false; exception when others then ok := true; end;
  if not ok then raise exception 'FAIL: B added a card to A''s deck'; end if;
  begin insert into public.deck_reports (deck_id, reason) values (d, 'x'); ok := false; exception when others then ok := true; end;
  if not ok then raise exception 'FAIL: B reported a private deck'; end if;
  insert into public.deck_subscriptions (deck_id) values (pub);
  insert into public.deck_reports (deck_id, reason) values (pub, 'test');
  insert into public.decks (title) values ('b deck') returning id into bd;
  insert into public.cards (deck_id, question, answer) values (bd, 'q', 'a') returning id into bc;
  select count(*) into n from public.weekly_leaderboard();          if n < 1 then raise exception 'FAIL: leaderboard is empty'; end if;

  -- A signed-out visitor gets nothing.
  reset role;
  set local role anon;
  begin select count(*) into n from public.decks; ok := false; exception when others then ok := true; end;
  if not ok then raise exception 'FAIL: signed-out visitor read decks'; end if;
  -- Catch the permission error only: a missing function must fail this test, not pass it.
  begin perform public.delete_account(); ok := false; exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAIL: signed-out visitor deleted an account'; end if;

  -- A deletes their account: everything A owns goes, B's account, deck and card stay.
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.delete_account();
  reset role;
  select count(*) into n from auth.users where id = a;                              if n <> 0 then raise exception 'FAIL: A''s login survived deletion'; end if;
  select count(*) into n from public.profiles where id = a;                         if n <> 0 then raise exception 'FAIL: A''s profile survived deletion'; end if;
  select count(*) into n from public.decks where id in (d, pub);                    if n <> 0 then raise exception 'FAIL: A''s decks survived deletion'; end if;
  select count(*) into n from public.cards where id = c;                            if n <> 0 then raise exception 'FAIL: A''s card survived deletion'; end if;
  select count(*) into n from public.card_progress where user_id = a;               if n <> 0 then raise exception 'FAIL: A''s progress survived deletion'; end if;
  select count(*) into n from public.review_days where user_id = a;                 if n <> 0 then raise exception 'FAIL: A''s review days survived deletion'; end if;
  select count(*) into n from public.play_rounds where user_id = a;                 if n <> 0 then raise exception 'FAIL: A''s rounds survived deletion'; end if;
  select count(*) into n from public.play_answers where user_id = a;                if n <> 0 then raise exception 'FAIL: A''s answers survived deletion'; end if;
  select count(*) into n from auth.users where id = b;                              if n <> 1 then raise exception 'FAIL: B''s login was deleted'; end if;
  select count(*) into n from public.profiles where id = b;                         if n <> 1 then raise exception 'FAIL: B''s profile was deleted'; end if;
  select count(*) into n from public.decks where id = bd;                           if n <> 1 then raise exception 'FAIL: B''s deck was deleted'; end if;
  select count(*) into n from public.cards where id = bc;                           if n <> 1 then raise exception 'FAIL: B''s card was deleted'; end if;

  reset role;
  raise exception 'RLS TEST PASSED (everything rolled back)';
end $$;
