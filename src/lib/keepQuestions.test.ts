import { expect, it, vi } from 'vitest';
import { createSupabaseStore } from './supabaseStore';

const library = [
  { id: 'chad', question: 'Which country does this flag belong to?', image: 'flag:td' },
  { id: 'canberra', question: 'What is the capital of Australia?', image: null },
  { id: 'canberra-again', question: 'What is the capital of Australia?', image: null },
];
const upserts: { table: string; rows: unknown }[] = [];
const owners: unknown[] = [];

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    from: (table: string) => ({
      select: () => ({
        eq: (_column: string, owner: string) => (owners.push(owner), {
          in: async (column: 'question' | 'image', values: string[]) => ({ data: library.filter((c) => values.includes(c[column] ?? '')), error: null }),
        }),
      }),
      upsert: async (rows: unknown) => (upserts.push({ table, rows }), { error: null }),
    }),
  }),
}));

it('saves each missed question once, from the library, and says how many it found', async () => {
  const found = await createSupabaseStore('http://localhost', 'anon-key').keepQuestions(['flag:td', 'What is the capital of Australia?', 'Not in the library']);
  expect(found).toBe(2);
  expect(upserts).toEqual([{ table: 'card_picks', rows: [{ card_id: 'chad' }, { card_id: 'canberra-again' }] }]);
  expect(new Set(owners)).toEqual(new Set(['00000000-0000-4000-8000-000000000001']));
});
