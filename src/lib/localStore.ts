import type { Card, Deck, Progress, Store } from './types';

// Device-only store: everything lives in this browser's localStorage. Used when no Supabase project is configured.
const KEY = 'retrivia.v1';
interface Data { decks: Deck[]; cards: Card[]; progress: Progress[]; days: Record<string, number> }

function read(): Data {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { decks: [], cards: [], progress: [], days: {}, ...JSON.parse(raw) };
  } catch {
    /* fall through to an empty deck */
  }
  return { decks: [], cards: [], progress: [], days: {} };
}
function write(d: Data) {
  localStorage.setItem(KEY, JSON.stringify(d));
}
const id = () => crypto.randomUUID();

export function createLocalStore(): Store {
  return {
    mode: 'local',
    async user() { return { id: 'local', email: null, username: null }; },
    onAuthChange() { return () => {}; },
    async signIn() { throw new Error('Accounts need a Supabase project. See the README.'); },
    async signOut() {},
    async setUsername() { throw new Error('Usernames need a Supabase project. See the README.'); },
    async listDecks() {
      const d = read();
      return d.decks.map((k) => ({ ...k, card_count: d.cards.filter((c) => c.deck_id === k.id).length }));
    },
    async createDeck(title, description) {
      const d = read();
      const deck: Deck = { id: id(), owner_id: 'local', title, description, is_public: false, owned: true, subscribed: false, card_count: 0, owner_name: null };
      d.decks.push(deck);
      write(d);
      return deck;
    },
    async updateDeck(deckId, patch) {
      const d = read();
      d.decks = d.decks.map((k) => (k.id === deckId ? { ...k, ...patch, is_public: false } : k));
      write(d);
    },
    async deleteDeck(deckId) {
      const d = read();
      const gone = new Set(d.cards.filter((c) => c.deck_id === deckId).map((c) => c.id));
      d.decks = d.decks.filter((k) => k.id !== deckId);
      d.cards = d.cards.filter((c) => c.deck_id !== deckId);
      d.progress = d.progress.filter((p) => !gone.has(p.card_id));
      write(d);
    },
    async listCards(deckIds) {
      const want = new Set(deckIds);
      return read().cards.filter((c) => want.has(c.deck_id)).map((c) => ({ ...c, alternatives: c.alternatives ?? [] }));
    },
    async addCard(deckId, question, answer, note, alternatives) {
      const d = read();
      const card: Card = { id: id(), deck_id: deckId, question, answer, note, alternatives, created_at: new Date().toISOString() };
      d.cards.push(card);
      write(d);
      return card;
    },
    async updateCard(cardId, patch) {
      const d = read();
      d.cards = d.cards.map((c) => (c.id === cardId ? { ...c, ...patch } : c));
      write(d);
    },
    async deleteCard(cardId) {
      const d = read();
      d.cards = d.cards.filter((c) => c.id !== cardId);
      d.progress = d.progress.filter((p) => p.card_id !== cardId);
      write(d);
    },
    async listProgress() { return read().progress; },
    async saveProgress(p) {
      const d = read();
      d.progress = [...d.progress.filter((x) => x.card_id !== p.card_id), p];
      write(d);
    },
    async recordReview(day) {
      const d = read();
      d.days[day] = (d.days[day] ?? 0) + 1;
      write(d);
    },
    async reviewDays() { return read().days; },
    async publicDecks() { return []; },
    async subscribe() {},
    async unsubscribe() {},
    async reportDeck() {},
    async leaderboard() { return []; },
  };
}
