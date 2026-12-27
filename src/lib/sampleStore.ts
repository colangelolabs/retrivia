import { createSupabaseStore } from './supabaseStore';
import type { Store } from './types';

// The app's own signed-in store, answered by a made-up server in this page. Not for merging.
// ?packs=fail or ?packs=slow breaks or delays only the Packs screen's requests; ?load=fail or ?load=slow every request.
const PACKS: [string, string, number][] = [
  ['Animals', 'science', 59], ['Art', 'arts', 42], ['Board Games', 'games', 54], ['Books', 'literature', 96], ['Cartoon & Animations', 'film-tv', 82],
  ['Celebrities', 'pop-culture', 44], ['Chemical elements', 'science', 183], ['Comics', 'pop-culture', 69], ['Computers', 'technology', 125], ['Currencies of the world', 'geography', 174],
  ['Daily additions: Art and theatre', 'arts', 50], ['Daily additions: Maths', 'math', 50], ['Daily additions: Mythology', 'mythology', 50], ['Daily additions: Politics and society', 'society', 50],
  ['Daily additions: Sports', 'sports', 45], ['Daily additions: Technology', 'technology', 5], ['Famous books and their authors', 'literature', 146], ['Famous paintings', 'arts', 88],
  ['FIFA World Cup winners', 'sports', 23], ['Film', 'film-tv', 237], ['Flags of the world', 'geography', 195], ['Gadgets', 'technology', 30], ['General Knowledge', 'general', 318], ['Geography', 'geography', 256],
  ['History', 'history', 311], ['Japanese Anime & Manga', 'pop-culture', 152], ['Mathematics', 'math', 51], ['Music', 'music', 363], ['Musicals & Theatres', 'arts', 28], ['Mythology', 'mythology', 49],
  ['Nobel Prize in Literature', 'literature', 90], ['Operas and musicals', 'music', 80], ['Politics', 'society', 45], ['Science & Nature', 'science', 205], ['Sports', 'sports', 141], ['Television', 'film-tv', 151],
  ['US state capitals', 'geography', 49], ['Vehicles', 'technology', 45], ['Video Games', 'games', 811], ['World capitals', 'geography', 167],
  ['Art and music class', 'arts', 31],
  ['Biology', 'science', 38],
  ['Books from school', 'literature', 37],
  ['Chemistry and the periodic table', 'science', 37],
  ['Civics', 'society', 35],
  ['College electives', 'general', 22],
  ['Computer science', 'technology', 25],
  ['Disney movies', 'film-tv', 76],
  ['Earth and space', 'science', 34],
  ['Economics and personal finance', 'society', 30],
  ['Emoji mix', 'general', 85],
  ['Emoji movies', 'film-tv', 93],
  ['English class', 'literature', 37],
  ['Grade school', 'general', 32],
  ['Math class', 'math', 40],
  ['Physics', 'science', 32],
  ['Psychology', 'science', 28],
  ['Spanish class', 'general', 27],
  ['US geography', 'geography', 33],
  ['US history', 'history', 50],
  ['Word scramble', 'games', 184],
  ['World history', 'history', 35],
].sort((a, b) => String(a[0]).localeCompare(String(b[0]))) as [string, string, number][];
const DONE: Record<string, [number, number]> = { 'Flags of the world': [120, 64], 'US state capitals': [49, 46], 'World capitals': [20, 0], 'FIFA World Cup winners': [9, 5] };
const URL_ = 'https://sample.supabase.co';
const ME = '11111111-1111-4111-8111-111111111111';
const LIB = '00000000-0000-4000-8000-000000000001';
const studying = new Set(['Flags of the world', 'US state capitals', 'World capitals']);
const day = 86_400_000;
const iso = (t: number) => new Date(t).toISOString();
const mode = new URLSearchParams(window.location.search);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const deck = ([title, , n]: [string, string, number]) => ({ id: title, owner_id: LIB, title, description: '', is_public: true, is_library: true, cards: [{ count: n }], owner: { username: 'Retrivia' } });
const cards = ([title, subject, n]: [string, string, number]) => Array.from({ length: n }, (_, i) => ({
  id: `${title}#${i}`, deck_id: title, question: `Sample question ${i + 1} from ${title}`, answer: `Answer ${i + 1}`, note: '', alternatives: [], subject, difficulty: (i % 3) + 1,
  image: null, source: 'retrivia', license: '', distractors: [], created_at: '2026-12-13T00:00:00Z',
}));
const now = Date.now();
const progress = Object.entries(DONE).flatMap(([id, [started, learned]]) => Array.from({ length: started }, (_, i) => ({
  user_id: ME, card_id: `${id}#${i}`, due: iso(now + 5 * day), interval_days: i < learned ? 38 : 6, ease: 2.5, reps: 3, lapses: 0, last_reviewed: iso(now), first_seen: iso(now - 30 * day),
})));

/** What the made-up server was asked, newest last, for reading in the page. */
export const asked: string[] = [];

async function answer(url: URL, init: RequestInit): Promise<Response> {
  const path = url.pathname.replace('/rest/v1/', '');
  const select = url.searchParams.get('select') ?? '';
  const method = init.method ?? 'GET';
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  const forPacks = select.includes('first:') || select === 'card_id,cards(deck_id)';
  const how = mode.get('load') ?? (forPacks ? mode.get('packs') : null);
  asked.push(`${method} ${path}?${decodeURIComponent(url.searchParams.toString())}`);
  if (how === 'slow') await wait(12_000);
  if (how === 'fail') return json({ message: 'The made-up server failed.' }, 400);
  const from = Number(url.searchParams.get('offset') ?? 0);
  const page = (rows: unknown[]) => json(rows.slice(from, from + Number(url.searchParams.get('limit') ?? 1000)));
  if (path === 'profiles') return json({ username: 'sample' });
  if (path === 'deck_subscriptions') {
    if (method === 'POST') { studying.add(JSON.parse(String(init.body)).deck_id); return json(null, 201); }
    if (method === 'DELETE') { studying.delete((url.searchParams.get('deck_id') ?? '').slice(3)); return new Response(null, { status: 204 }); }
    return json(PACKS.filter((p) => studying.has(p[0])).map((p) => ({ decks: deck(p) })));
  }
  if (path === 'decks') return json(url.searchParams.has('owner_id') ? [] : PACKS.map((p) => ({ ...deck(p), first: [{ subject: p[1] }] })));
  if (path === 'cards') return page(PACKS.filter((p) => studying.has(p[0])).flatMap(cards));
  if (path === 'card_progress') return page(forPacks ? progress.map((p) => ({ card_id: p.card_id, cards: { deck_id: p.card_id.split('#')[0] } })) : progress);
  return json([]);
}

const real = window.fetch.bind(window);
window.fetch = (input, init = {}) => {
  const url = new URL(input instanceof Request ? input.url : String(input), window.location.href);
  return url.origin === URL_ ? answer(url, input instanceof Request ? input : init) : real(input, init);
};
const part = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const exp = Math.floor(now / 1000) + 30 * 86_400;
const token = `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ sub: ME, exp, role: 'authenticated' })}.c2FtcGxl`;
localStorage.setItem('sb-sample-auth-token', JSON.stringify({ access_token: token, refresh_token: 'sample', token_type: 'bearer', expires_in: 30 * 86_400, expires_at: exp, user: { id: ME, email: null, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: iso(now) } }));
Object.assign(window, { asked });

export const sampleStore: Store = createSupabaseStore(URL_, 'sample');
