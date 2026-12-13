export interface User { id: string; email: string | null; username: string | null }

export interface Deck {
  id: string;
  owner_id: string;
  title: string;
  description: string;
  is_public: boolean;
  owned: boolean;
  subscribed: boolean;
  card_count: number;
  owner_name: string | null;
}

export interface Card {
  id: string;
  deck_id: string;
  question: string;
  answer: string;
  note: string;
  /** Other answers the author accepts, besides `answer`. */
  alternatives: string[];
  created_at: string;
}

/** Where one user is on the review schedule for one card. Times are epoch milliseconds. */
export interface Progress {
  card_id: string;
  due: number;
  interval: number; // days until the next review; 0 while a card is new or being relearned
  ease: number;
  reps: number;
  lapses: number;
  last: number | null;
  first_seen: number;
}

export interface LeaderRow { username: string; reviews: number }

export interface Store {
  mode: 'local' | 'cloud';
  user(): Promise<User | null>;
  onAuthChange(fn: () => void): () => void;
  signIn(email: string): Promise<void>;
  signOut(): Promise<void>;
  setUsername(name: string): Promise<void>;
  listDecks(): Promise<Deck[]>;
  createDeck(title: string, description: string, isPublic: boolean): Promise<Deck>;
  updateDeck(id: string, patch: Partial<Pick<Deck, 'title' | 'description' | 'is_public'>>): Promise<void>;
  deleteDeck(id: string): Promise<void>;
  listCards(deckIds: string[]): Promise<Card[]>;
  addCard(deckId: string, question: string, answer: string, note: string, alternatives: string[]): Promise<Card>;
  updateCard(id: string, patch: Partial<Pick<Card, 'question' | 'answer' | 'note' | 'alternatives'>>): Promise<void>;
  deleteCard(id: string): Promise<void>;
  listProgress(): Promise<Progress[]>;
  saveProgress(p: Progress): Promise<void>;
  recordReview(day: string): Promise<void>;
  reviewDays(): Promise<Record<string, number>>;
  publicDecks(search: string): Promise<Deck[]>;
  subscribe(deckId: string): Promise<void>;
  unsubscribe(deckId: string): Promise<void>;
  reportDeck(deckId: string, reason: string): Promise<void>;
  leaderboard(): Promise<LeaderRow[]>;
}
