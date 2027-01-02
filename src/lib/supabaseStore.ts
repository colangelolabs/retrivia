import { createClient } from '@supabase/supabase-js';
import type { BankCount, Card, Deck, Pack, PlayStat, Progress, RoundAnswer, RoundSummary, SentFields, SimilarCard, Store, Submission, User } from './types';

type Row = Record<string, any>;

function fail(error: { message: string } | null): void {
  if (error) throw new Error(error.message);
}

export function createSupabaseStore(url: string, anonKey: string): Store {
  const sb = createClient(url, anonKey);

  async function uid(): Promise<string> {
    const { data } = await sb.auth.getSession();
    const id = data.session?.user.id;
    if (!id) throw new Error('You are signed out. Sign in and try again.');
    return id;
  }

  const toDeck = (r: Row, me: string, subscribed: boolean): Deck => ({
    id: r.id,
    owner_id: r.owner_id,
    title: r.title,
    description: r.description ?? '',
    is_public: !!r.is_public,
    owned: r.owner_id === me,
    subscribed,
    card_count: r.cards?.[0]?.count ?? 0,
    owner_name: r.owner?.username ?? null,
  });

  const toProgress = (r: Row): Progress => ({
    card_id: r.card_id,
    due: Date.parse(r.due),
    interval: r.interval_days,
    ease: r.ease,
    reps: r.reps,
    lapses: r.lapses,
    last: r.last_reviewed ? Date.parse(r.last_reviewed) : null,
    first_seen: Date.parse(r.first_seen),
  });

  // decks reach profiles two ways (owner, and subscribers through deck_subscriptions), so name the owner link.
  const toCard = (r: Row): Card => ({
    id: r.id, deck_id: r.deck_id, question: r.question, answer: r.answer, note: r.note ?? '', alternatives: r.alternatives ?? [],
    subject: r.subject ?? 'general', difficulty: r.difficulty ?? 2, image: r.image ?? null, source: r.source ?? 'user', license: r.license ?? '', distractors: r.distractors ?? [], created_at: r.created_at,
  });

  const toSubmission = (r: Row): Submission => ({
    id: r.id, question: r.question, answer: r.answer, alternatives: r.alternatives ?? [], subject: r.subject, difficulty: r.difficulty,
    status: r.status, created_at: r.created_at, from: r.sender?.username ?? null,
  });
  // Only these columns may be written, so nothing else a caller passes along is sent.
  const sent = (f: SentFields) => ({ question: f.question, answer: f.answer, alternatives: f.alternatives, subject: f.subject, difficulty: f.difficulty });

  const DECK_FIELDS = '*, cards(count), owner:profiles!decks_owner_id_fkey(username)';

  return {
    mode: 'cloud',

    async user(): Promise<User | null> {
      const { data } = await sb.auth.getSession();
      const u = data.session?.user;
      if (!u) return null;
      const { data: profile } = await sb.from('profiles').select('username').eq('id', u.id).maybeSingle();
      return { id: u.id, email: u.email ?? null, username: profile?.username ?? null };
    },

    async accessToken() {
      return (await sb.auth.getSession()).data.session?.access_token ?? null;
    },

    onAuthChange(fn) {
      const { data } = sb.auth.onAuthStateChange((event) => {
        // Supabase asks that nothing awaits its client inside this callback, so defer.
        if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') setTimeout(fn, 0);
      });
      return () => data.subscription.unsubscribe();
    },

    async signIn(email) {
      const { error } = await sb.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: window.location.origin + window.location.pathname },
      });
      fail(error);
    },

    async signInWithPassword(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw new Error(error.code === 'invalid_credentials' ? 'That email and password do not match. If you have not set a password yet, use the sign-in link.' : error.message);
    },

    async setPassword(password) {
      fail((await sb.auth.updateUser({ password })).error);
    },

    async signOut() {
      fail((await sb.auth.signOut()).error);
    },

    // The server-side sessions go with the user, so only the browser's copy is cleared.
    // A local sign-out drops the stored session before it contacts the server, so its error is ignored: the account is already deleted.
    async deleteAccount() {
      fail((await sb.rpc('delete_account')).error);
      await sb.auth.signOut({ scope: 'local' });
    },

    async setUsername(name) {
      const { error } = await sb.from('profiles').update({ username: name }).eq('id', await uid());
      if (error?.code === '23505') throw new Error('That username is taken.');
      fail(error);
    },

    async listDecks() {
      const me = await uid();
      const [own, subs] = await Promise.all([
        sb.from('decks').select(DECK_FIELDS).eq('owner_id', me).order('created_at'),
        sb.from('deck_subscriptions').select(`decks(${DECK_FIELDS})`).eq('user_id', me),
      ]);
      fail(own.error);
      fail(subs.error);
      const subscribed = (subs.data ?? [])
        .map((r: Row) => r.decks)
        .filter((d: Row | null) => d && d.owner_id !== me)
        .map((d: Row) => toDeck(d, me, true));
      return [...(own.data ?? []).map((r: Row) => toDeck(r, me, false)), ...subscribed];
    },

    async createDeck(title, description, isPublic) {
      const me = await uid();
      const { data, error } = await sb.from('decks').insert({ title, description, is_public: isPublic }).select().single();
      fail(error);
      return toDeck(data as Row, me, false);
    },

    async updateDeck(id, patch) {
      fail((await sb.from('decks').update(patch).eq('id', id)).error);
    },

    async deleteDeck(id) {
      fail((await sb.from('decks').delete().eq('id', id)).error);
    },

    async listCards(deckIds) {
      if (!deckIds.length) return [];
      // Supabase returns at most 1000 rows per request, so page through.
      const all: Card[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await sb.from('cards').select('*').in('deck_id', deckIds).order('created_at').order('id').range(from, from + 999);
        fail(error);
        all.push(...(data ?? []).map(toCard));
        if (!data || data.length < 1000) return all;
      }
    },

    async addCard(deckId, fields) {
      const { data, error } = await sb.from('cards').insert({ deck_id: deckId, ...fields }).select().single();
      fail(error);
      return toCard(data as Row);
    },

    async updateCard(id, patch) {
      fail((await sb.from('cards').update(patch).eq('id', id)).error);
    },

    async deleteCard(id) {
      fail((await sb.from('cards').delete().eq('id', id)).error);
    },

    async listProgress() {
      const all: Progress[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await sb.from('card_progress').select('*').order('card_id').range(from, from + 999);
        fail(error);
        all.push(...(data ?? []).map(toProgress));
        if (!data || data.length < 1000) return all;
      }
    },

    async saveProgress(p) {
      const { error } = await sb.from('card_progress').upsert({
        user_id: await uid(),
        card_id: p.card_id,
        due: new Date(p.due).toISOString(),
        interval_days: p.interval,
        ease: p.ease,
        reps: p.reps,
        lapses: p.lapses,
        last_reviewed: p.last ? new Date(p.last).toISOString() : null,
        first_seen: new Date(p.first_seen).toISOString(),
      });
      fail(error);
    },

    async recordReview(day) {
      fail((await sb.rpc('record_review', { p_day: day })).error);
    },

    async reviewDays() {
      const since = new Date(Date.now() - 400 * 86_400_000).toISOString().slice(0, 10);
      const { data, error } = await sb.from('review_days').select('day, reviews').gte('day', since);
      fail(error);
      return Object.fromEntries((data ?? []).map((r: Row) => [r.day, r.reviews]));
    },

    async publicDecks(search) {
      const me = await uid();
      let q = sb.from('decks').select(DECK_FIELDS).eq('is_public', true).neq('owner_id', me).order('created_at', { ascending: false }).limit(50);
      const term = search.trim().replace(/[%_\\]/g, '');
      if (term) q = q.ilike('title', `%${term}%`);
      const { data, error } = await q;
      fail(error);
      return (data ?? []).map((r: Row) => toDeck(r, me, false));
    },

    async packs() {
      // A few library decks mix subjects; those are filed under the first by name.
      const { data, error } = await sb.from('decks').select('id, title, cards(count), first:cards(subject)')
        .eq('is_library', true).eq('is_public', true).order('title').order('subject', { referencedTable: 'first' }).limit(1, { referencedTable: 'first' });
      fail(error);
      return (data ?? []).map((r: Row): Pack => ({ id: r.id, title: r.title, subject: r.first?.[0]?.subject ?? 'general', questions: r.cards?.[0]?.count ?? 0 }));
    },

    async reviewedDecks() {
      const all = new Map<string, string>();
      for (let from = 0; ; from += 1000) {
        const { data, error } = await sb.from('card_progress').select('card_id, cards(deck_id)').order('card_id').range(from, from + 999);
        fail(error);
        for (const r of (data ?? []) as Row[]) if (r.cards) all.set(r.card_id, r.cards.deck_id);
        if (!data || data.length < 1000) return all;
      }
    },

    async subscribe(deckId) {
      fail((await sb.from('deck_subscriptions').upsert({ user_id: await uid(), deck_id: deckId })).error);
    },

    async unsubscribe(deckId) {
      fail((await sb.from('deck_subscriptions').delete().eq('deck_id', deckId).eq('user_id', await uid())).error);
    },

    async reportDeck(deckId, reason) {
      const { error } = await sb.from('deck_reports').insert({ deck_id: deckId, reason });
      if (error?.code === '23505') return; // already reported by this user
      fail(error);
    },

    async pickedCards() {
      const { data, error } = await sb.from('card_picks').select('cards(*)').eq('user_id', await uid());
      fail(error);
      return (data ?? []).map((r: Row) => r.cards).filter(Boolean).map(toCard);
    },

    async pickCard(cardId) {
      fail((await sb.from('card_picks').upsert({ card_id: cardId }, { onConflict: 'user_id,card_id', ignoreDuplicates: true })).error);
    },

    async unpickCard(cardId) {
      fail((await sb.from('card_picks').delete().eq('card_id', cardId).eq('user_id', await uid())).error);
    },

    async similarCards(question) {
      const { data, error } = await sb.rpc('similar_cards', { p_question: question });
      fail(error);
      return (data ?? []) as SimilarCard[];
    },

    async sampleCards(subjects, difficulties, count) {
      const { data, error } = await sb.rpc('sample_cards', { p_subjects: subjects, p_difficulties: difficulties, p_count: count });
      fail(error);
      return (data ?? []).map(toCard);
    },

    async bankCounts() {
      const { data, error } = await sb.rpc('bank_counts');
      fail(error);
      return (data ?? []) as BankCount[];
    },

    async startRound(round) {
      const { data, error } = await sb.from('play_rounds')
        .insert({ card_ids: round.cardIds, subjects: round.subjects, difficulties: round.difficulties, timer: round.timer, replay_of: round.replayOf })
        .select('id').single();
      fail(error);
      return (data as Row).id as string;
    },

    async recordAnswer(roundId, answer) {
      fail((await sb.from('play_answers').insert({ round_id: roundId, ...answer, given: answer.given.slice(0, 200) })).error);
    },

    async roundHistory(limit) {
      const { data, error } = await sb.rpc('play_history', { p_limit: limit });
      fail(error);
      return (data ?? []).map((r: Row): RoundSummary => ({ ...(r as RoundSummary), answered: Number(r.answered), correct: Number(r.correct) }));
    },

    async roundDetail(roundId) {
      const [round, answers] = await Promise.all([
        sb.from('play_rounds').select('card_ids').eq('id', roundId).single(),
        sb.from('play_answers').select('position, card_id, result, given, helped, timed_out').eq('round_id', roundId).order('position'),
      ]);
      fail(round.error); fail(answers.error);
      const ids = ((round.data as Row).card_ids ?? []) as string[];
      const found = await sb.from('cards').select('*').in('id', ids);
      fail(found.error);
      const byId = new Map((found.data ?? []).map((r: Row) => [r.id as string, toCard(r)]));
      return { cards: ids.map((id) => byId.get(id)).filter((c): c is Card => !!c), answers: (answers.data ?? []) as RoundAnswer[] };
    },

    async playStats() {
      const { data, error } = await sb.rpc('play_stats');
      fail(error);
      return (data ?? []).map((r: Row): PlayStat => ({ subject: r.subject, difficulty: r.difficulty, answered: Number(r.answered), correct: Number(r.correct) }));
    },

    async clearPlayHistory() {
      fail((await sb.from('play_rounds').delete().eq('user_id', await uid())).error);
    },

    async leaderboard() {
      const { data, error } = await sb.rpc('weekly_leaderboard');
      fail(error);
      return (data ?? []) as { username: string; reviews: number }[];
    },

    async sendQuestion(fields) {
      fail((await sb.from('question_submissions').insert(sent(fields))).error);
    },

    async sentQuestions() {
      const { data, error } = await sb.from('question_submissions').select('*').eq('submitter_id', await uid()).order('created_at', { ascending: false }).limit(50);
      fail(error);
      return (data ?? []).map(toSubmission);
    },

    async canReview() {
      const { data, error } = await sb.from('reviewers').select('user_id').eq('user_id', await uid()).maybeSingle();
      fail(error);
      return !!data;
    },

    async waitingQuestions() {
      if (!(await this.canReview())) return [];
      const { data, error } = await sb.from('question_submissions').select('*, sender:profiles(username)').eq('status', 'waiting').order('created_at').limit(100);
      fail(error);
      return (data ?? []).map(toSubmission);
    },

    async reviewQuestion(id, approve, fields) {
      const f = sent(fields);
      fail((await sb.rpc('review_question', { p_id: id, p_approve: approve, p_question: f.question, p_answer: f.answer, p_alternatives: f.alternatives, p_subject: f.subject, p_difficulty: f.difficulty })).error);
    },
  };
}
