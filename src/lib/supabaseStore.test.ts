import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSupabaseStore } from './supabaseStore';

type Row = Record<string, any>;

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ from: (table: string) => query(table) }),
}));

const db = { cards: [] as Row[], requests: 0 };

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
