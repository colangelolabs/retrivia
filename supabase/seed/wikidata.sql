-- Generates 1,000 library questions from Wikidata (https://www.wikidata.org, CC0 / public domain).
-- Run library.sql and flags.sql first: country names and difficulty are taken from the flag cards.
-- Wikidata changes over time, so a re-run will not give exactly the same questions.

-- Part 1: fetch ---------------------------------------------------------------------------
create extension if not exists http with schema extensions;
create table public.wd_raw (name text primary key, data jsonb not null);
alter table public.wd_raw enable row level security;

create function public.wd_fetch(p_name text, p_sparql text) returns integer
language plpgsql security definer set search_path = public, extensions as $$
declare r record; n integer;
begin
  perform http_set_curlopt('CURLOPT_TIMEOUT', '70');
  perform http_set_curlopt('CURLOPT_CONNECTTIMEOUT', '10');
  select status, content into r from http(('GET', 'https://query.wikidata.org/sparql?format=json&query=' || urlencode(p_sparql),
    array[http_header('User-Agent', 'RetriviaImport/1.0 (https://retrivia.app; one-off question import)'), http_header('Accept', 'application/sparql-results+json')], null, null)::http_request);
  if r.status <> 200 then raise exception 'Wikidata returned % %', r.status, left(r.content, 300); end if;
  insert into public.wd_raw values (p_name, r.content::jsonb -> 'results' -> 'bindings') on conflict (name) do update set data = excluded.data;
  select jsonb_array_length(data) into n from public.wd_raw where name = p_name;
  return n;
end $$;
revoke execute on function public.wd_fetch(text, text) from public, anon, authenticated;

-- Run these one or two at a time; the larger ones take close to a minute.
select public.wd_fetch('capitals', 'SELECT ?code ?aLabel WHERE { ?c wdt:P297 ?code; wdt:P36 ?a. SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } }');
select public.wd_fetch('currencies', 'SELECT ?code ?aLabel WHERE { ?c wdt:P297 ?code; p:P38 ?s. ?s ps:P38 ?a. FILTER NOT EXISTS { ?s pq:P582 ?e } FILTER NOT EXISTS { ?s wikibase:rank wikibase:DeprecatedRank } SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } }');
select public.wd_fetch('states', 'SELECT ?qLabel ?aLabel WHERE { ?q wdt:P31 wd:Q35657; wdt:P36 ?a. SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } }');
select public.wd_fetch('elements', 'SELECT ?qLabel ?symbol ?num WHERE { ?q wdt:P31 wd:Q11344; wdt:P246 ?symbol; wdt:P1086 ?num. SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } }');
select public.wd_fetch('books', 'SELECT ?q ?qLabel ?aLabel ?sl WHERE { { SELECT ?q ?a ?sl WHERE { ?q wdt:P31 wd:Q7725634; wikibase:sitelinks ?sl. FILTER(?sl > 60) ?q wdt:P50 ?a. } } SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } }');
select public.wd_fetch('books2', 'SELECT ?q ?qLabel ?aLabel ?sl WHERE { { SELECT ?q ?a ?sl WHERE { ?q wdt:P31 wd:Q47461344; wikibase:sitelinks ?sl. FILTER(?sl > 60) ?q wdt:P50 ?a. } } SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } }');
select public.wd_fetch('paintings', 'SELECT ?q ?qLabel ?aLabel ?sl WHERE { { SELECT ?q ?a ?sl WHERE { ?q wdt:P31 wd:Q3305213; wikibase:sitelinks ?sl. FILTER(?sl > 30) ?q wdt:P170 ?a. } } SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } }');
select public.wd_fetch('operas', 'SELECT ?q ?qLabel ?aLabel ?sl WHERE { { SELECT ?q ?a ?sl WHERE { ?q wdt:P31 wd:Q58483083; wikibase:sitelinks ?sl. FILTER(?sl > 25) ?q wdt:P86 ?a. } } SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } }');
select public.wd_fetch('nobel_lit', 'SELECT ?aLabel ?date WHERE { ?a p:P166 ?s. ?s ps:P166 wd:Q37922; pq:P585 ?date. SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } }');
select public.wd_fetch('worldcup', 'SELECT ?qLabel ?aLabel WHERE { ?q wdt:P3450 wd:Q19317; wdt:P1346 ?a. SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } }');

-- Part 2: build candidate questions -------------------------------------------------------
-- Items with more Wikipedia language editions ("sitelinks") are treated as better known.
create table public.wd_cards (deck text, question text, answer text, alternatives text[], subject text, difficulty smallint, weight integer default 0);
alter table public.wd_cards enable row level security;

with rows as (select w.name, kv.o from public.wd_raw w, jsonb_array_elements(w.data) kv(o)),
r as (
  select name, o->'code'->>'value' code, o->'qLabel'->>'value' q, o->'aLabel'->>'value' a, o->'q'->>'value' qid, (o->'sl'->>'value')::int sl,
         o->'symbol'->>'value' symbol, (o->'num'->>'value')::int num, left(o->'date'->>'value', 4) yr
  from rows),
-- Drop rows where Wikidata has no English label.
ok as (select * from r where (a is null or (a !~ '^Q[0-9]+$' and a not like 'http%')) and (q is null or (q !~ '^Q[0-9]+$' and q not like 'http%'))),
country as (
  select upper(substring(image from 6)) code, difficulty,
    case when answer in ('Bahamas','Netherlands','Philippines','United Kingdom','United States of America','Gambia','Maldives','Comoros','Seychelles','Solomon Islands','Marshall Islands','United Arab Emirates','Central African Republic','Dominican Republic','Democratic Republic of the Congo','Republic of the Congo','Federated States of Micronesia') then 'the ' else '' end || answer as name
  from public.cards where image like 'flag:%'),
-- Countries with several capitals accept any of them. Two disputed capitals are left out.
caps as (select c.name, c.difficulty, array_agg(distinct ok.a order by ok.a) v from ok join country c using (code) where ok.name = 'capitals' and c.code not in ('IL','PS') group by 1, 2 having count(distinct ok.a) <= 3),
curs as (select c.name, c.difficulty, min(ok.a) a from ok join country c using (code) where ok.name = 'currencies' group by 1, 2 having count(distinct ok.a) = 1),
books as (select q, min(a) a, max(sl) sl from ok where name in ('books','books2') and q !~* '^(epistle|gospel|book of|acts of|first |second |third |letter )' and a !~* 'various|anonymous|apostle|evangelist|unknown' group by q, qid having count(distinct a) = 1),
paint as (select q, min(a) a, max(sl) sl from ok where name = 'paintings' and a !~* 'anonymous|unknown|workshop' group by q, qid having count(distinct a) = 1),
opera as (select q, min(a) a, max(sl) sl from ok where name = 'operas' group by q, qid having count(distinct a) = 1),
nobel as (select yr, min(a) a from ok where name = 'nobel_lit' group by yr having count(distinct a) = 1),
el as (select distinct on (num) q, symbol, num from ok where name = 'elements' and num between 1 and 118 order by num, q),
-- A surname alone is accepted for people.
sur(a, alt) as (select a, case when a ~ ' ' and a !~* ' the (younger|elder)$' then array[regexp_replace(a, '^.* ', '')] else '{}'::text[] end
  from (select a from books union select a from paint union select a from opera union select a from nobel) x)
insert into public.wd_cards
select 'World capitals', 'What is the capital of ' || name || '?', v[1], v[2:], 'geography', difficulty, 0 from caps
union all select 'Currencies of the world', 'What is the currency of ' || name || '?', upper(left(a,1)) || substring(a from 2), case when a ~ ' ' then array[regexp_replace(a, '^.* ', '')] else '{}'::text[] end, 'geography', greatest(difficulty, 2), 0 from curs
union all select 'US state capitals', 'What is the capital of the US state of ' || q || '?', a, '{}', 'geography', 2, 0 from ok where name = 'states'
union all select 'US state capitals', 'What is the capital of the US state of Alaska?', 'Juneau', '{}', 'geography', 2, 0
union all select 'Chemical elements', 'Which chemical element has the symbol ' || symbol || '?', initcap(q), '{}', 'science', case when num <= 20 then 1 when num <= 56 then 2 else 3 end, 0 from el
union all select 'Chemical elements', 'What is the chemical symbol for ' || q || '?', symbol, '{}', 'science', case when num <= 20 then 1 when num <= 56 then 2 else 3 end, 0 from el
union all select 'Famous books and their authors', 'Who wrote “' || q || '”?', b.a, s.alt, 'literature', case when sl > 110 then 1 when sl > 80 then 2 else 3 end, sl from books b join sur s using (a)
union all select 'Famous paintings', 'Who painted “' || q || '”?', p.a, s.alt, 'arts', case when sl > 70 then 1 when sl > 42 then 2 else 3 end, sl from paint p join sur s using (a)
union all select 'Operas and musicals', 'Who composed the music for “' || q || '”?', o.a, s.alt, 'music', case when sl > 55 then 2 else 3 end, sl from opera o join sur s using (a)
union all select 'Nobel Prize in Literature', 'Who won the Nobel Prize in Literature in ' || yr || '?', n.a, s.alt, 'literature', 3, 0 from nobel n join sur s using (a) where yr::int >= 1930
union all select 'FIFA World Cup winners', 'Which country won the ' || left(q, 4) || ' FIFA World Cup?', regexp_replace(a, ' (men''s )?national (association )?football team$', ''), case when left(q,4) in ('1954','1974','1990') then array['West Germany'] else '{}'::text[] end, 'sports', case when left(q,4)::int >= 1990 then 2 else 3 end, 0 from ok where name = 'worldcup';

update public.wd_cards set alternatives = alternatives || regexp_replace(answer, '^.*? ((van|von|da|de|di|del|della|le|la) .*)$', '\1')
  where answer ~ ' (van|von|da|de|di|del|della|le|la) ' and deck in ('Famous books and their authors','Famous paintings','Operas and musicals','Nobel Prize in Literature');
-- Skip questions the bank already has, and repeats.
delete from public.wd_cards w where exists (select 1 from public.cards c where lower(regexp_replace(c.question, '[^a-zA-Z0-9 ]', '', 'g')) = lower(regexp_replace(w.question, '[^a-zA-Z0-9 ]', '', 'g')));
delete from public.wd_cards a using public.wd_cards b where a.ctid > b.ctid and a.question = b.question;
-- Trim to 1,000, least-known first.
delete from public.wd_cards where deck = 'Operas and musicals' and ctid in (select ctid from public.wd_cards where deck = 'Operas and musicals' order by weight desc offset 80);
delete from public.wd_cards where ctid in (select ctid from public.wd_cards where deck = 'Chemical elements' and difficulty = 3 order by question like 'What is the chemical symbol%' desc, md5(question) limit greatest((select count(*) from public.wd_cards) - 1000, 0));

-- Part 3: load, then remove the tools -----------------------------------------------------
-- Multiple-choice options are three other answers from the same deck.
with new_decks as (
  insert into public.decks (owner_id, title, description, is_public, is_library)
  select '00000000-0000-4000-8000-000000000001', deck, 'Generated from Wikidata (public domain, CC0).', true, true from (select distinct deck from public.wd_cards) d
  returning id, title)
insert into public.cards (deck_id, question, answer, alternatives, subject, difficulty, source, license, distractors)
select d.id, w.question, w.answer, w.alternatives, w.subject, w.difficulty, 'wikidata', 'CC0',
  array(select x.answer from (select distinct o.answer from public.wd_cards o where o.deck = w.deck and left(o.question, 10) = left(w.question, 10) and o.answer <> w.answer and o.answer <> all (w.alternatives)) x order by md5(x.answer || w.question) limit 3)
from public.wd_cards w join new_decks d on d.title = w.deck;

drop function public.wd_fetch(text, text);
drop table public.wd_raw;
drop table public.wd_cards;
drop extension http;
