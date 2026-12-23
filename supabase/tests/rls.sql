-- Checks the access rules and the quotas as signed-in test users. Run in the Supabase SQL editor.
-- It always ends with an error on purpose, which rolls back everything it created:
--   "RLS TEST PASSED ..." means every check held; any other error is a real failure.
do $$
declare a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); d uuid; c uuid; pub uuid; bd uuid; bc uuid; r uuid; n int; ok boolean; cn text;
  q uuid := gen_random_uuid(); s uuid := gen_random_uuid(); qd uuid; qd2 uuid; ids uuid[]; msg text;
begin
  insert into auth.users (id, email) values (a, 'rls-a@test.invalid'), (b, 'rls-b@test.invalid');

  -- User A creates a private deck with one card, reviews it, and a public deck.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into public.decks (title) values ('private deck') returning id into d;
  insert into public.cards (deck_id, question, answer) values (d, 'q', 'a') returning id into c;
  insert into public.card_progress (card_id, due) values (c, now());
  insert into public.decks (title, is_public) values ('public deck', true) returning id into pub;
  insert into public.cards (deck_id, question, answer) values (pub, 'q', 'a');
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
  begin perform public.weekly_leaderboard(); ok := false; exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAIL: B read the leaderboard, which is switched off'; end if;

  -- Play counts and deals library questions only, so A's public card is not among them.
  if (select coalesce(sum(questions), 0) from public.bank_counts()) <> (select count(*) from public.cards x join public.decks y on y.id = x.deck_id where y.is_library and not y.hidden_by_admin)
    then raise exception 'FAIL: Play draws on more than the library'; end if;

  -- A signed-out visitor gets nothing.
  reset role;
  set local role anon;
  begin select count(*) into n from public.decks; ok := false; exception when others then ok := true; end;
  if not ok then raise exception 'FAIL: signed-out visitor read decks'; end if;
  -- Catch the permission error only: a missing function must fail this test, not pass it.
  begin perform public.delete_account(); ok := false; exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAIL: signed-out visitor deleted an account'; end if;

  -- Quotas: the last allowed row goes in, the next is refused, and a multi-row insert that crosses a
  -- limit is refused as a whole. Each refusal must carry its own message; any other error fails the script.
  reset role;
  insert into auth.users (id, email) values (q, 'rls-q@test.invalid'), (s, 'rls-s@test.invalid');
  perform set_config('request.jwt.claims', json_build_object('sub', q, 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into public.decks (title) values ('qd') returning id into qd;
  insert into public.decks (title) values ('qd2') returning id into qd2;

  -- 500 cards per deck: the 500th is accepted, the 501st refused, in single rows and in one statement.
  insert into public.cards (deck_id, question, answer) select qd, 'q' || g, 'a' from generate_series(1, 499) g;
  insert into public.cards (deck_id, question, answer) values (qd, 'q500', 'a');
  begin insert into public.cards (deck_id, question, answer) values (qd, 'q501', 'a'); ok := false;
  exception when raise_exception then get stacked diagnostics msg = message_text; ok := msg = 'Card limit reached (500 cards per deck)'; end;
  if not ok then raise exception 'FAIL: a 501st card was not refused with the card limit message'; end if;
  select count(*) into n from public.cards where deck_id = qd;  if n <> 500 then raise exception 'FAIL card quota: deck holds % cards, not 500', n; end if;
  begin insert into public.cards (deck_id, question, answer) select qd2, 'q' || g, 'a' from generate_series(1, 501) g; ok := false;
  exception when raise_exception then get stacked diagnostics msg = message_text; ok := msg = 'Card limit reached (500 cards per deck)'; end;
  if not ok then raise exception 'FAIL: a 501-row insert was not refused with the card limit message'; end if;
  select count(*) into n from public.cards where deck_id = qd2;  if n <> 0 then raise exception 'FAIL card quota: the refused insert left % cards', n; end if;
  insert into public.cards (deck_id, question, answer) select qd2, 'q' || g, 'a' from generate_series(1, 500) g;
  select count(*) into n from public.cards where deck_id = qd2;  if n <> 500 then raise exception 'FAIL card quota: deck holds % cards, not 500', n; end if;

  -- 50 decks per account: q holds 2, so 45 more make 47.
  insert into public.decks (title) select 'q' || g from generate_series(1, 45) g;
  begin insert into public.decks (title) select 'x' || g from generate_series(1, 4) g; ok := false;
  exception when raise_exception then get stacked diagnostics msg = message_text; ok := msg = 'Deck limit reached (50 decks per account)'; end;
  if not ok then raise exception 'FAIL: a multi-row insert past 50 decks was not refused with the deck limit message'; end if;
  select count(*) into n from public.decks where owner_id = q;  if n <> 47 then raise exception 'FAIL deck quota: refused insert left % decks, not 47', n; end if;
  insert into public.decks (title) select 'y' || g from generate_series(1, 2) g;
  insert into public.decks (title) values ('the 50th');
  begin insert into public.decks (title) values ('the 51st'); ok := false;
  exception when raise_exception then get stacked diagnostics msg = message_text; ok := msg = 'Deck limit reached (50 decks per account)'; end;
  if not ok then raise exception 'FAIL: a 51st deck was not refused with the deck limit message'; end if;
  select count(*) into n from public.decks where owner_id = q;  if n <> 50 then raise exception 'FAIL deck quota: q holds % decks, not 50', n; end if;

  -- 200 rounds a day: q has none yet. Every row gets now(), the transaction start, so all fall inside the window.
  insert into public.play_rounds (card_ids) select array[c] from generate_series(1, 198);
  begin insert into public.play_rounds (card_ids) select array[c] from generate_series(1, 4); ok := false;
  exception when raise_exception then get stacked diagnostics msg = message_text; ok := msg = 'Round limit reached (200 rounds a day)'; end;
  if not ok then raise exception 'FAIL: a multi-row insert past 200 rounds was not refused with the round limit message'; end if;
  select count(*) into n from public.play_rounds;  if n <> 198 then raise exception 'FAIL round quota: refused insert left % rounds, not 198', n; end if;
  insert into public.play_rounds (card_ids) values (array[c]);
  insert into public.play_rounds (card_ids) values (array[c]);
  begin insert into public.play_rounds (card_ids) values (array[c]); ok := false;
  exception when raise_exception then get stacked diagnostics msg = message_text; ok := msg = 'Round limit reached (200 rounds a day)'; end;
  if not ok then raise exception 'FAIL: a 201st round was not refused with the round limit message'; end if;
  select count(*) into n from public.play_rounds;  if n <> 200 then raise exception 'FAIL round quota: q holds % rounds, not 200', n; end if;

  -- 100 subscriptions per user. S owns 50 decks, so 101 decks exist with q's 50 and A's public deck.
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', s, 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into public.decks (title) select 's' || g from generate_series(1, 50) g;
  reset role;
  select array_agg(id) into ids from public.decks where owner_id in (q, s) or id = pub;
  if cardinality(ids) <> 101 then raise exception 'FAIL: expected 101 decks to subscribe to, found %', cardinality(ids); end if;
  set local role authenticated;
  insert into public.deck_subscriptions (deck_id) select u from unnest(ids[1:98]) u;
  begin insert into public.deck_subscriptions (deck_id) select u from unnest(ids[99:101]) u; ok := false;
  exception when raise_exception then get stacked diagnostics msg = message_text; ok := msg = 'You can study at most 100 shared decks'; end;
  if not ok then raise exception 'FAIL: a multi-row insert past 100 subscriptions was not refused with the subscription limit message'; end if;
  select count(*) into n from public.deck_subscriptions;  if n <> 98 then raise exception 'FAIL subscription quota: refused insert left % subscriptions, not 98', n; end if;
  insert into public.deck_subscriptions (deck_id) select u from unnest(ids[99:100]) u;
  begin insert into public.deck_subscriptions (deck_id) values (ids[101]); ok := false;
  exception when raise_exception then get stacked diagnostics msg = message_text; ok := msg = 'You can study at most 100 shared decks'; end;
  if not ok then raise exception 'FAIL: a 101st subscription was not refused with the subscription limit message'; end if;
  select count(*) into n from public.deck_subscriptions;  if n <> 100 then raise exception 'FAIL subscription quota: s holds % subscriptions, not 100', n; end if;

  -- 1,000 saved questions per user. S saves 1,001 of the cards above (a pick needs only a card to exist).
  reset role;
  select array_agg(id) into ids from (select id from public.cards where deck_id in (qd, qd2, d) limit 1001) x;
  if cardinality(ids) <> 1001 then raise exception 'FAIL: expected 1001 cards to save, found %', cardinality(ids); end if;
  set local role authenticated;
  insert into public.card_picks (card_id) select u from unnest(ids[1:998]) u;
  begin insert into public.card_picks (card_id) select u from unnest(ids[999:1001]) u; ok := false;
  exception when raise_exception then get stacked diagnostics msg = message_text; ok := msg = 'You can save at most 1,000 questions'; end;
  if not ok then raise exception 'FAIL: a multi-row insert past 1,000 picks was not refused with the pick limit message'; end if;
  select count(*) into n from public.card_picks;  if n <> 998 then raise exception 'FAIL pick quota: refused insert left % picks, not 998', n; end if;
  insert into public.card_picks (card_id) select u from unnest(ids[999:1000]) u;
  begin insert into public.card_picks (card_id) values (ids[1001]); ok := false;
  exception when raise_exception then get stacked diagnostics msg = message_text; ok := msg = 'You can save at most 1,000 questions'; end;
  if not ok then raise exception 'FAIL: a 1,001st pick was not refused with the pick limit message'; end if;
  select count(*) into n from public.card_picks;  if n <> 1000 then raise exception 'FAIL pick quota: s holds % picks, not 1000', n; end if;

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
