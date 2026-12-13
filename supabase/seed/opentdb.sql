-- Loads the Open Trivia Database (https://opentdb.com, CC BY-SA 4.0) into library decks.
-- Run library.sql first. Then run part 1, call the fetch function until it reports "done"
-- (each call makes one request every 5 seconds, as the API's rate limit asks), then run part 2.

-- Part 1: tools ---------------------------------------------------------------------------
create extension if not exists http with schema extensions;

create table public.opentdb_raw (
  id bigint generated always as identity primary key,
  category text not null, type text not null, difficulty text not null,
  question text not null, correct_answer text not null, incorrect_answers jsonb not null
);
alter table public.opentdb_raw enable row level security;
create table public.opentdb_state (id integer primary key default 1, token text, amount integer not null default 50, done boolean not null default false);
alter table public.opentdb_state enable row level security;
insert into public.opentdb_state (id) values (1);

create function public.opentdb_fetch(p_calls integer) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare st public.opentdb_state; j jsonb; code integer; got integer := 0; calls integer := 0;
begin
  select * into st from public.opentdb_state where id = 1;
  if st.done then return 'done, rows=' || (select count(*) from public.opentdb_raw); end if;
  perform http_set_curlopt('CURLOPT_TIMEOUT', '20');
  perform http_set_curlopt('CURLOPT_CONNECTTIMEOUT', '10');
  if st.token is null then
    select content::jsonb ->> 'token' into st.token from http_get('https://opentdb.com/api_token.php?command=request');
    update public.opentdb_state set token = st.token where id = 1;
    perform pg_sleep(5.2);
  end if;
  while calls < p_calls loop
    calls := calls + 1;
    select content::jsonb into j from http_get('https://opentdb.com/api.php?amount=' || st.amount || '&type=multiple&encode=base64&token=' || st.token);
    code := (j ->> 'response_code')::integer;
    if code = 0 then
      insert into public.opentdb_raw (category, type, difficulty, question, correct_answer, incorrect_answers)
      select convert_from(decode(r ->> 'category', 'base64'), 'UTF8'), convert_from(decode(r ->> 'type', 'base64'), 'UTF8'),
             convert_from(decode(r ->> 'difficulty', 'base64'), 'UTF8'), convert_from(decode(r ->> 'question', 'base64'), 'UTF8'),
             convert_from(decode(r ->> 'correct_answer', 'base64'), 'UTF8'),
             (select jsonb_agg(convert_from(decode(x, 'base64'), 'UTF8')) from jsonb_array_elements_text(r -> 'incorrect_answers') x)
      from jsonb_array_elements(j -> 'results') r;
      got := got + jsonb_array_length(j -> 'results');
    elsif code in (1, 4) then
      -- Fewer questions remain than were asked for: ask for fewer, and stop when even one fails.
      if st.amount = 1 then
        update public.opentdb_state set done = true where id = 1;
        return 'done, rows=' || (select count(*) from public.opentdb_raw);
      end if;
      st.amount := greatest(1, st.amount / 2);
      update public.opentdb_state set amount = st.amount where id = 1;
    elsif code <> 5 then
      raise exception 'Open Trivia Database returned code %', code;
    end if;
    perform pg_sleep(5.2);
  end loop;
  return 'fetched ' || got || ' this call, amount=' || st.amount || ', rows=' || (select count(*) from public.opentdb_raw);
end $$;
revoke execute on function public.opentdb_fetch(integer) from public, anon, authenticated;

-- select public.opentdb_fetch(12);   -- repeat until it returns "done, rows=..."

-- Part 2: turn the raw rows into decks and cards, then remove the tools ---------------------
-- Multiple-choice questions only. Questions that only make sense with the options in view
-- ("Which of these...") are left out, because answers are typed.
with map(category, subject) as (values
 ('General Knowledge','general'),('Entertainment: Books','literature'),('Entertainment: Film','film-tv'),('Entertainment: Music','music'),
 ('Entertainment: Musicals & Theatres','arts'),('Entertainment: Television','film-tv'),('Entertainment: Video Games','games'),('Entertainment: Board Games','games'),
 ('Science & Nature','science'),('Science: Computers','technology'),('Science: Mathematics','math'),('Mythology','mythology'),('Sports','sports'),
 ('Geography','geography'),('History','history'),('Politics','society'),('Art','arts'),('Celebrities','pop-culture'),('Animals','science'),('Vehicles','technology'),
 ('Entertainment: Comics','pop-culture'),('Science: Gadgets','technology'),('Entertainment: Japanese Anime & Manga','pop-culture'),('Entertainment: Cartoon & Animations','film-tv')),
new_decks as (
  insert into public.decks (owner_id, title, description, is_public, is_library)
  select '00000000-0000-4000-8000-000000000001', regexp_replace(category, '^(Entertainment|Science): ', ''), 'Questions from the Open Trivia Database, CC BY-SA 4.0.', true, true from map
  returning id, title),
picked as (
  select distinct on (lower(btrim(r.question))) r.*, m.subject
  from public.opentdb_raw r join map m using (category)
  where not (r.question ~* '(which|what) (one )?of (these|the following)|following|\mnot\M|these |which of|true or false|except' or r.correct_answer ~* '^(all|none|both) of|^(true|false)$')
    and char_length(r.correct_answer) <= 60
  order by lower(btrim(r.question)), r.id)
insert into public.cards (deck_id, question, answer, subject, difficulty, source, license, distractors)
select d.id, btrim(p.question), btrim(p.correct_answer), p.subject, case p.difficulty when 'easy' then 1 when 'hard' then 3 else 2 end, 'opentdb', 'CC BY-SA 4.0',
       array(select btrim(x) from jsonb_array_elements_text(p.incorrect_answers) x)
from picked p join new_decks d on d.title = regexp_replace(p.category, '^(Entertainment|Science): ', '');

drop function public.opentdb_fetch(integer);
drop table public.opentdb_raw;
drop table public.opentdb_state;
drop extension http;
