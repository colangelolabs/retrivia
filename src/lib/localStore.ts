import { normalize } from './match';
import type { Card, Deck, NewRound, PlayStat, Progress, RoundAnswer, Store, Submission } from './types';

interface LocalRound extends NewRound { id: string; created_at: string; answers: RoundAnswer[] }

const fill = (c: Card): Card => ({ ...c, alternatives: c.alternatives ?? [], subject: c.subject ?? 'general', difficulty: c.difficulty ?? 2, image: c.image ?? null, source: c.source ?? 'user', license: c.license ?? '', distractors: c.distractors ?? [] });

// Device-only store: everything lives in this browser's localStorage. Used when no Supabase project is configured.
const KEY = 'retrivia.v1';
interface Data { decks: Deck[]; cards: Card[]; progress: Progress[]; days: Record<string, number>; rounds: LocalRound[]; sent: Submission[] }

function read(): Data {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { decks: [], cards: [], progress: [], days: {}, rounds: [], sent: [], ...JSON.parse(raw) };
  } catch {
    /* fall through to an empty deck */
  }
  return { decks: [], cards: [], progress: [], days: {}, rounds: [], sent: [] };
}
function write(d: Data) {
  localStorage.setItem(KEY, JSON.stringify(d));
}
const id = () => crypto.randomUUID();
/** The deck that approved questions join. */
const SENT_DECK = 'Sent in by players';

export function createLocalStore(): Store {
  return {
    mode: 'local',
    async user() { return { id: 'local', email: null, username: null }; },
    async accessToken() { return null; },
    onAuthChange() { return () => {}; },
    async signIn() { throw new Error('Accounts need a Supabase project. See the README.'); },
    async signInWithPassword() { throw new Error('Accounts need a Supabase project. See the README.'); },
    async setPassword() {},
    async signOut() {},
    async deleteAccount() {},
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
      return read().cards.filter((c) => want.has(c.deck_id)).map(fill);
    },
    async addCard(deckId, fields) {
      const d = read();
      const card: Card = { id: id(), deck_id: deckId, ...fields, image: null, source: 'user', license: '', distractors: [], created_at: new Date().toISOString() };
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
    async packs() { return []; },
    async reviewedDecks() { return new Map(); },
    async subscribe() {},
    async unsubscribe() {},
    async reportDeck() {},
    async pickedCards() { return []; },
    async pickCard() {},
    async unpickCard() {},
    async similarCards(question) {
      const q = normalize(question);
      const d = read();
      return d.cards.filter((c) => normalize(c.question) === q).slice(0, 5).map((c) => ({
        id: c.id, deck_id: c.deck_id, question: c.question, answer: c.answer, subject: c.subject ?? 'general', difficulty: c.difficulty ?? 2,
        deck_title: d.decks.find((k) => k.id === c.deck_id)?.title ?? '', score: 1,
      }));
    },
    async sampleCards(subjects, difficulties, count) {
      const pool = read().cards.map(fill).filter((c) => (!subjects.length || subjects.includes(c.subject)) && (!difficulties.length || difficulties.includes(c.difficulty)));
      return pool.map((c) => [Math.random(), c] as const).sort((a, b) => a[0] - b[0]).slice(0, count).map((x) => x[1]);
    },
    async bankCounts() {
      const counts = new Map<string, number>();
      for (const c of read().cards.map(fill)) counts.set(`${c.subject}|${c.difficulty}`, (counts.get(`${c.subject}|${c.difficulty}`) ?? 0) + 1);
      return [...counts].map(([k, questions]) => ({ subject: k.split('|')[0], difficulty: Number(k.split('|')[1]), questions }));
    },
    async startRound(round) {
      const d = read();
      const r: LocalRound = { ...round, id: id(), created_at: new Date().toISOString(), answers: [] };
      d.rounds.push(r);
      write(d);
      return r.id;
    },
    async recordAnswer(roundId, answer) {
      const d = read();
      d.rounds.find((r) => r.id === roundId)?.answers.push(answer);
      write(d);
    },
    async roundHistory(limit) {
      return read().rounds.slice().reverse().slice(0, limit).map((r) => ({
        id: r.id, created_at: r.created_at, timer: r.timer, subjects: r.subjects, difficulties: r.difficulties, replay_of: r.replayOf,
        questions: r.cardIds.length, answered: r.answers.length, correct: r.answers.filter((a) => a.result === 'right').length,
      }));
    },
    async roundDetail(roundId) {
      const d = read();
      const r = d.rounds.find((x) => x.id === roundId);
      if (!r) throw new Error('That round is no longer saved.');
      const byId = new Map(d.cards.map((c) => [c.id, fill(c)]));
      return { cards: r.cardIds.map((cid) => byId.get(cid)).filter((c): c is Card => !!c), answers: r.answers };
    },
    async playStats() {
      const d = read();
      const cards = new Map(d.cards.map((c) => [c.id, fill(c)]));
      const sums = new Map<string, PlayStat>();
      for (const a of d.rounds.flatMap((r) => r.answers)) {
        const c = a.card_id ? cards.get(a.card_id) : undefined;
        if (!c) continue;
        const key = `${c.subject}|${c.difficulty}`;
        const s = sums.get(key) ?? { subject: c.subject, difficulty: c.difficulty, answered: 0, correct: 0 };
        s.answered += 1;
        if (a.result === 'right') s.correct += 1;
        sums.set(key, s);
      }
      return [...sums.values()];
    },
    async clearPlayHistory() {
      const d = read();
      d.rounds = [];
      write(d);
    },
    async leaderboard() { return []; },
    // One person uses this copy, so they both send and check.
    async sendQuestion(fields) {
      const d = read();
      d.sent.push({ ...fields, id: id(), status: 'waiting', created_at: new Date().toISOString(), from: null });
      write(d);
    },
    async sentQuestions() { return read().sent.slice().reverse(); },
    async canReview() { return true; },
    async waitingQuestions() { return read().sent.filter((s) => s.status === 'waiting'); },
    async reviewQuestion(sentId, approve, fields) {
      const d = read();
      const one = d.sent.find((s) => s.id === sentId && s.status === 'waiting');
      if (!one) throw new Error('That question has already been checked');
      if (approve) {
        if (d.cards.some((c) => normalize(c.question) === normalize(fields.question))) throw new Error('That question is already in the bank');
        let deck = d.decks.find((k) => k.title === SENT_DECK);
        if (!deck) {
          deck = { id: id(), owner_id: 'local', title: SENT_DECK, description: '', is_public: false, owned: true, subscribed: false, card_count: 0, owner_name: null };
          d.decks.push(deck);
        }
        const { question, answer, alternatives, subject, difficulty } = fields;
        d.cards.push({ id: id(), deck_id: deck.id, question, answer, alternatives, subject, difficulty, note: '', image: null, source: 'sent-in', license: '', distractors: [], created_at: new Date().toISOString() });
      }
      one.status = approve ? 'approved' : 'declined';
      write(d);
    },
  };
}
