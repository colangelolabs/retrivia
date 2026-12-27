import { createLocalStore } from './localStore';
import type { Card, Deck, Pack, Progress, Store } from './types';

// Made-up progress over the real pack names and sizes, to look at the Packs screen signed out. Not for merging.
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
const packs: Pack[] = PACKS.map(([title, subject, questions]) => ({ id: title, title, subject, questions }));
const studying = new Set(['Flags of the world', 'US state capitals', 'World capitals']);

const cardsOf = (p: Pack): Card[] => Array.from({ length: p.questions }, (_, i) => ({
  id: `${p.id}-${i}`, deck_id: p.id, question: `Sample question ${i + 1} from ${p.title}`, answer: `Answer ${i + 1}`, note: '', alternatives: [], subject: p.subject, difficulty: 2,
  image: null, source: 'retrivia', license: '', distractors: [], created_at: '2026-12-13T00:00:00Z',
}));
const now = Date.now();
const progress: Progress[] = Object.entries(DONE).flatMap(([id, [started, learned]]) => Array.from({ length: started }, (_, i) => ({
  card_id: `${id}-${i}`, deck_id: id, due: now + 5 * 86_400_000, interval: i < learned ? 38 : 6, ease: 2.5, reps: 3, lapses: 0, last: now, first_seen: now - 30 * 86_400_000,
})));

export const sampleStore: Store = {
  ...createLocalStore(),
  mode: 'cloud',
  async user() { return { id: 'sample', email: null, username: 'sample' }; },
  async listDecks() {
    return packs.filter((p) => studying.has(p.id)).map((p): Deck => ({ id: p.id, owner_id: 'library', title: p.title, description: '', is_public: true, owned: false, subscribed: true, card_count: p.questions, owner_name: 'Retrivia' }));
  },
  async listCards(ids) { return packs.filter((p) => ids.includes(p.id)).flatMap(cardsOf); },
  async listProgress() { return progress; },
  async reviewDays() { return {}; },
  async packs() { return packs; },
  async subscribe(id) { studying.add(id); },
  async unsubscribe(id) { studying.delete(id); },
};
