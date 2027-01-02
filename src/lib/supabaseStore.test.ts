import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSupabaseStore } from './supabaseStore';

type Row = Record<string, any>;

const db = { cards: [] as Row[], requests: 0 };
const account = { rpcError: null as { message: string } | null, rpcCalls: [] as string[], signOutScopes: [] as unknown[], signOutError: null as { message: string } | null };
const signIns = { calls: [] as Row[], error: null as { code?: string; message: string } | null };

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    from: (table: string) => query(table),
    rpc: async (fn: string) => (account.rpcCalls.push(fn), { data: null, error: account.rpcError }),
    auth: {
      signOut: async (options?: { scope?: string }) => (account.signOutScopes.push(options?.scope), { error: account.signOutError }),
      signInWithOtp: async (request: Row) => (signIns.calls.push(request), { error: signIns.error }),
      signInWithPassword: async (request: Row) => (signIns.calls.push(request), { error: signIns.error }),
    },
  }),
}));

// Like PostgreSQL, rows that tie on every requested order column come back in a different order on each request.
function query(table: string) {
  const orders: string[] = [];
  let deckIds: string[] = [];
  let span = [0, Infinity];
  const q: Record<string, any> = {
    select: () => q,
    in: (_column: string, ids: string[]) => ((deckIds = ids), q),
    order: (column: string) => (orders.push(column), q),
    range: (from: number, to: number) => ((span = [from, to]), q),
    then: (resolve: (result: unknown) => unknown) => {
      expect(table).toBe('cards');
      const reversed = db.requests++ % 2 === 1;
      const rows = db.cards
        .map((card, index) => ({ card, index }))
        .filter(({ card }) => deckIds.includes(card.deck_id))
        .sort((a, b) => {
          for (const column of orders) {
            if (a.card[column] !== b.card[column]) return a.card[column] < b.card[column] ? -1 : 1;
          }
          return reversed ? b.index - a.index : a.index - b.index;
        });
      return resolve({ data: rows.slice(span[0], span[1] + 1).map(({ card }) => card), error: null });
    },
  };
  return q;
}

const makeCards = (count: number): Row[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `card-${String(i).padStart(4, '0')}`,
    deck_id: i % 2 ? 'deck-b' : 'deck-a',
    question: `q${i}`,
    answer: `a${i}`,
    created_at: '2026-01-01T00:00:00Z',
  }));

const store = () => createSupabaseStore('http://localhost', 'anon-key');

describe('listCards', () => {
  beforeEach(() => {
    db.cards = [];
    db.requests = 0;
  });

  it('returns every card exactly once when it pages through cards that share a timestamp', async () => {
    db.cards = makeCards(1500);
    const cards = await store().listCards(['deck-a', 'deck-b']);
    expect(db.requests).toBe(2);
    expect(cards).toHaveLength(1500);
    expect(new Set(cards.map((c) => c.id))).toEqual(new Set(db.cards.map((c) => c.id)));
  });

  it('reads fewer than 1000 cards in one request', async () => {
    db.cards = makeCards(40);
    const cards = await store().listCards(['deck-a', 'deck-b']);
    expect(db.requests).toBe(1);
    expect(cards).toHaveLength(40);
  });

  it('stops on an empty page when there are exactly 1000 cards', async () => {
    db.cards = makeCards(1000);
    const cards = await store().listCards(['deck-a', 'deck-b']);
    expect(db.requests).toBe(2);
    expect(cards).toHaveLength(1000);
  });

  it('returns nothing without a request when there are no decks', async () => {
    db.cards = makeCards(40);
    expect(await store().listCards([])).toEqual([]);
    expect(db.requests).toBe(0);
  });
});

describe('deleteAccount', () => {
  beforeEach(() => {
    account.rpcError = null;
    account.rpcCalls = [];
    account.signOutScopes = [];
    account.signOutError = null;
  });

  it('calls the delete_account function once, then clears only the local session', async () => {
    await store().deleteAccount();
    expect(account.rpcCalls).toEqual(['delete_account']);
    expect(account.signOutScopes).toEqual(['local']);
  });

  it('still resolves when the local sign-out returns an error', async () => {
    account.signOutError = { message: 'Failed to fetch' };
    await expect(store().deleteAccount()).resolves.toBeUndefined();
    expect(account.signOutScopes).toEqual(['local']);
  });

  it('rejects with the server message and keeps the session when the function fails', async () => {
    account.rpcError = { message: 'Sign in to delete your account' };
    await expect(store().deleteAccount()).rejects.toThrow('Sign in to delete your account');
    expect(account.rpcCalls).toEqual(['delete_account']);
    expect(account.signOutScopes).toEqual([]);
  });
});

describe('signing in', () => {
  beforeEach(() => {
    signIns.calls = [];
    signIns.error = null;
    vi.stubGlobal('window', { location: { origin: 'https://retrivia.example.test', pathname: '/' } });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('sends the bot check token with a link request and with a password', async () => {
    await store().signIn('someone@example.test', 'token-1');
    await store().signInWithPassword('someone@example.test', 'a password', 'token-2');
    expect(signIns.calls.map((call) => call.options.captchaToken)).toEqual(['token-1', 'token-2']);
  });

  it('sends no token when there was no bot check', async () => {
    await store().signIn('someone@example.test');
    expect(signIns.calls[0].options.captchaToken).toBeUndefined();
  });

  it('says so when new accounts are closed, whichever code Supabase uses', async () => {
    for (const code of ['otp_disabled', 'signup_disabled']) {
      signIns.error = { code, message: 'Signups not allowed' };
      await expect(store().signIn('someone@example.test')).rejects.toThrow('Retrivia is not open to new accounts yet.');
    }
  });

  it('rejects when the server refuses the bot check', async () => {
    signIns.error = { code: 'captcha_failed', message: 'captcha protection: request disallowed' };
    await expect(store().signInWithPassword('someone@example.test', 'a password')).rejects.toThrow('The bot check did not pass. Try again.');
  });

  it("shows Supabase's own message for any other error", async () => {
    signIns.error = { code: 'validation_failed', message: 'Unable to validate email address' };
    await expect(store().signIn('someone@example.test')).rejects.toThrow('Unable to validate email address');
  });
});
