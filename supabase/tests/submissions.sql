-- Checks who can send, read and approve sent questions. Run in the Supabase SQL editor.
-- It always ends with an error on purpose, which rolls back everything it created:
--   "SUBMISSIONS TEST PASSED ..." means every check held; any other error is a real failure.
do $$
declare a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); rev uuid := gen_random_uuid(); s uuid; s2 uuid; c uuid; n int; ok boolean; msg text;
begin
  insert into auth.users (id, email) values (a, 'sub-a@test.invalid'), (b, 'sub-b@test.invalid'), (rev, 'sub-r@test.invalid');
  insert into auth.users (id, email) values ('00000000-0000-4000-8000-000000000001', 'sub-library@test.invalid') on conflict (id) do nothing;
  insert into public.reviewers (user_id) values (rev);

  -- Signed-out visitors get nothing.
  perform set_config('request.jwt.claims', '{"role": "anon"}', true);
  set local role anon;
  begin select count(*) into n from public.question_submissions; ok := false; exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAIL: a signed-out visitor read submissions'; end if;
  begin insert into public.question_submissions (question, answer) values ('q', 'a'); ok := false; exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAIL: a signed-out visitor sent a question'; end if;
  begin perform public.review_question(gen_random_uuid(), true, 'q', 'a', '{}', 'general', 2::smallint); ok := false; exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAIL: a signed-out visitor could call review_question'; end if;
  reset role;

  -- A sends one. A cannot set its status, send as someone else, approve it or make themselves a reviewer.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into public.question_submissions (question, answer, subject, difficulty) values ('Made-up test question?', 'yes', 'science', 1);
  select id into s from public.question_submissions;
  begin insert into public.question_submissions (question, answer, status) values ('q', 'a', 'approved'); ok := false; exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAIL: a sender set the status'; end if;
  begin insert into public.question_submissions (submitter_id, question, answer) values (b, 'q', 'a'); ok := false; exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAIL: a question was sent as someone else'; end if;
  begin update public.question_submissions set status = 'approved' where id = s; ok := false; exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAIL: a sender changed a submission'; end if;
  begin perform public.review_question(s, true, 'Made-up test question?', 'yes', '{}', 'science', 1::smallint); ok := false; exception when others then get stacked diagnostics msg = message_text; ok := msg like 'Only a reviewer%'; end;
  if not ok then raise exception 'FAIL: a sender approved their own question'; end if;
  begin insert into public.reviewers (user_id) values (a); ok := false; exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAIL: a user made themselves a reviewer'; end if;
  select count(*) into n from public.cards where question = 'Made-up test question?';
  if n <> 0 then raise exception 'FAIL: a question joined the bank unapproved'; end if;

  -- B sees neither A's question nor who reviews.
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  select count(*) into n from public.question_submissions;  if n <> 0 then raise exception 'FAIL: B read A''s submission'; end if;
  select count(*) into n from public.reviewers;  if n <> 0 then raise exception 'FAIL: B read the reviewers'; end if;

  -- The reviewer sees it and approves an edited wording. It joins the bank in a library deck.
  perform set_config('request.jwt.claims', json_build_object('sub', rev, 'role', 'authenticated')::text, true);
  select count(*) into n from public.question_submissions where status = 'waiting';  if n <> 1 then raise exception 'FAIL: the reviewer sees % waiting', n; end if;
  perform public.review_question(s, true, '  Made-up test question, fixed?  ', 'yes', array['yeah'], 'history', 3::smallint);
  select k.id into c from public.cards k join public.decks d on d.id = k.deck_id
    where k.question = 'Made-up test question, fixed?' and k.subject = 'history' and k.difficulty = 3 and k.source = 'sent-in' and d.is_library and d.is_public and d.title = 'Sent in by players';
  if c is null then raise exception 'FAIL: the approved question is not in the bank as edited'; end if;
  select count(*) into n from public.question_submissions where id = s and status = 'approved' and card_id = c;  if n <> 1 then raise exception 'FAIL: the submission was not marked approved'; end if;
  begin perform public.review_question(s, false, 'q', 'a', '{}', 'general', 2::smallint); ok := false; exception when others then get stacked diagnostics msg = message_text; ok := msg like '%already been checked'; end;
  if not ok then raise exception 'FAIL: a question was checked twice'; end if;
  begin update public.decks set title = 'x' where title = 'Sent in by players'; get diagnostics n = row_count; ok := n = 0; exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAIL: the reviewer changed a library deck directly'; end if;

  -- The same wording is not added twice; declining adds nothing.
  insert into public.question_submissions (question, answer) values ('made-up test question, FIXED?', 'yes');
  select id into s2 from public.question_submissions where status = 'waiting';
  begin perform public.review_question(s2, true, 'made-up test question, FIXED?', 'yes', '{}', 'general', 2::smallint); ok := false; exception when others then get stacked diagnostics msg = message_text; ok := msg like '%already in the bank'; end;
  if not ok then raise exception 'FAIL: a question was added twice'; end if;
  perform public.review_question(s2, false, 'q', 'a', '{}', 'general', 2::smallint);
  select count(*) into n from public.question_submissions where id = s2 and status = 'declined' and card_id is null;  if n <> 1 then raise exception 'FAIL: declining did not work'; end if;

  -- At most 20 waiting from one account.
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  for i in 1..20 loop insert into public.question_submissions (question, answer) values ('waiting ' || i, 'a'); end loop;
  begin insert into public.question_submissions (question, answer) values ('one too many', 'a'); ok := false; exception when others then get stacked diagnostics msg = message_text; ok := msg like 'You have 20%'; end;
  if not ok then raise exception 'FAIL: the waiting limit did not hold'; end if;

  -- Deleting an account takes its submissions and leaves the approved card.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform public.delete_account();
  reset role;
  select count(*) into n from public.question_submissions where id = s;  if n <> 0 then raise exception 'FAIL: a submission outlived its account'; end if;
  select count(*) into n from public.cards where id = c;  if n <> 1 then raise exception 'FAIL: the approved card went with the account'; end if;

  raise exception 'SUBMISSIONS TEST PASSED (everything rolled back)';
end $$;
