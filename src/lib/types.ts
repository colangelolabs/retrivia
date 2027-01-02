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

/** A themed deck from the built-in library. */
export interface Pack { id: string; title: string; subject: string; questions: number }

export interface Card {
  id: string;
  deck_id: string;
  question: string;
  answer: string;
  note: string;
  /** Other answers the author accepts, besides `answer`. */
  alternatives: string[];
  subject: string;
  /** 1 easy, 2 medium, 3 hard */
  difficulty: number;
  /** Picture key such as "flag:fr", or null. See lib/images.ts. */
  image: string | null;
  /** Where the question came from: "user", "opentdb", "retrivia" or "sent-in". */
  source: string;
  license: string;
  /** Wrong options, for questions that can also be shown as multiple choice. */
  distractors: string[];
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

/** The fields a person fills in when writing a question. */
export type CardFields = Pick<Card, 'question' | 'answer' | 'note' | 'alternatives' | 'subject' | 'difficulty'>;

/** An existing question that resembles one being typed. */
export interface SimilarCard { id: string; deck_id: string; question: string; answer: string; subject: string; difficulty: number; deck_title: string; score: number }

export interface BankCount { subject: string; difficulty: number; questions: number }

/** A finished or unfinished Play round, with its score so far. */
export interface RoundSummary {
  id: string;
  created_at: string;
  timer: string;
  subjects: string[];
  difficulties: number[];
  /** The first round of the same question set, when this one is a replay. */
  replay_of: string | null;
  questions: number;
  answered: number;
  correct: number;
}

/** What is stored for one answer in a round. */
export interface RoundAnswer { position: number; card_id: string | null; result: 'right' | 'wrong'; given: string; helped: boolean; timed_out: boolean }

export interface NewRound { cardIds: string[]; subjects: string[]; difficulties: number[]; timer: string; replayOf: string | null }

export interface PlayStat { subject: string; difficulty: number; answered: number; correct: number }

export interface LeaderRow { username: string; reviews: number }

/** What someone fills in to send a question in for the shared bank. */
export type SentFields = Pick<Card, 'question' | 'answer' | 'alternatives' | 'subject' | 'difficulty'>;

/** A question sent in for the bank, and what became of it. */
export interface Submission extends SentFields {
  id: string;
  status: 'waiting' | 'approved' | 'declined';
  created_at: string;
  /** The sender's username, if they have one. */
  from: string | null;
}

export interface Store {
  mode: 'local' | 'cloud';
  user(): Promise<User | null>;
  /** What proves to the server who is signed in, or null when nobody is. */
  accessToken(): Promise<string | null>;
  onAuthChange(fn: () => void): () => void;
  /** Emails a one-time sign-in link. */
  signIn(email: string): Promise<void>;
  signInWithPassword(email: string, password: string): Promise<void>;
  /** Sets or changes the signed-in user's password. */
  setPassword(password: string): Promise<void>;
  signOut(): Promise<void>;
  /** Permanently deletes the signed-in account and everything it owns, then ends the browser's session. */
  deleteAccount(): Promise<void>;
  setUsername(name: string): Promise<void>;
  listDecks(): Promise<Deck[]>;
  createDeck(title: string, description: string, isPublic: boolean): Promise<Deck>;
  updateDeck(id: string, patch: Partial<Pick<Deck, 'title' | 'description' | 'is_public'>>): Promise<void>;
  deleteDeck(id: string): Promise<void>;
  listCards(deckIds: string[]): Promise<Card[]>;
  addCard(deckId: string, fields: CardFields): Promise<Card>;
  updateCard(id: string, patch: Partial<CardFields>): Promise<void>;
  deleteCard(id: string): Promise<void>;
  listProgress(): Promise<Progress[]>;
  saveProgress(p: Progress): Promise<void>;
  recordReview(day: string): Promise<void>;
  reviewDays(): Promise<Record<string, number>>;
  publicDecks(search: string): Promise<Deck[]>;
  packs(): Promise<Pack[]>;
  /** The deck of every question this user has reviewed, keyed by question id. */
  reviewedDecks(): Promise<Map<string, string>>;
  subscribe(deckId: string): Promise<void>;
  unsubscribe(deckId: string): Promise<void>;
  reportDeck(deckId: string, reason: string): Promise<void>;
  /** Questions saved from the bank into this user's reviews. */
  pickedCards(): Promise<Card[]>;
  pickCard(cardId: string): Promise<void>;
  unpickCard(cardId: string): Promise<void>;
  similarCards(question: string): Promise<SimilarCard[]>;
  sampleCards(subjects: string[], difficulties: number[], count: number): Promise<Card[]>;
  bankCounts(): Promise<BankCount[]>;
  /** Records the start of a Play round and returns its id. */
  startRound(round: NewRound): Promise<string>;
  recordAnswer(roundId: string, answer: RoundAnswer): Promise<void>;
  roundHistory(limit: number): Promise<RoundSummary[]>;
  /** The questions of a past round in their original order, and what was answered. Questions deleted since are left out. */
  roundDetail(roundId: string): Promise<{ cards: Card[]; answers: RoundAnswer[] }>;
  playStats(): Promise<PlayStat[]>;
  /** Deletes every recorded round and answer. */
  clearPlayHistory(): Promise<void>;
  leaderboard(): Promise<LeaderRow[]>;
  /** Sends a question in. Nothing joins the bank until a reviewer approves it. */
  sendQuestion(fields: SentFields): Promise<void>;
  /** This user's own sent questions, newest first. */
  sentQuestions(): Promise<Submission[]>;
  /** Whether this user may approve what people send in. */
  canReview(): Promise<boolean>;
  /** Everything still to be checked, oldest first. Empty for anyone who may not review. */
  waitingQuestions(): Promise<Submission[]>;
  /** Approves a question, worded as given, or declines it. */
  reviewQuestion(id: string, approve: boolean, fields: SentFields): Promise<void>;
}
