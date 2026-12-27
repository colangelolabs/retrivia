// Questions missed in a public quiz and waiting for their owner to sign in. public/quizzes/quiz.js writes
// the list when someone presses "Keep these"; the app reads it here.
const KEY = 'retrivia.kept';
const WEEK = 7 * 86_400_000;

/** The keys of the waiting questions (see src/quizzes/keep.ts). A list older than a week is dropped, so it does not surprise anyone. */
export function waitingQuestions(now = Date.now()): string[] {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { at?: unknown; keys?: unknown } | null;
    if (!saved) return [];
    if (typeof saved.at === 'number' && now - saved.at < WEEK && Array.isArray(saved.keys)) return saved.keys.filter((k): k is string => typeof k === 'string').slice(0, 100);
    forgetQuestions();
  } catch { /* no storage, or not ours: nothing is waiting */ }
  return [];
}

export function forgetQuestions() {
  try { localStorage.removeItem(KEY); } catch { /* nothing was stored */ }
}
