import { quizzes } from './index';
import { isFlag, type Quiz, type QuizCard } from './types';

/** The library account, which owns the question bank. */
export const LIBRARY = '00000000-0000-4000-8000-000000000001';
const DECK = 'From the quizzes';

/** A quiz question as a card to review, where there are no choices to pick from. */
export interface KeptCard {
  question: string;
  answer: string;
  note: string;
  alternatives: string[];
  subject: string;
  difficulty: number;
  image: string | null;
}

/**
 * What the browser remembers for a missed question, and how the app then finds it in the question bank:
 * the picture's key for a flag, and otherwise the question's wording.
 */
export function keepKey(c: QuizCard): string {
  const right = c.choices[c.answer];
  return isFlag(right) ? `flag:${right.flag}` : (c.keep?.question ?? c.q);
}

const countries = new Intl.DisplayNames(['en'], { type: 'region' });
const SUBJECTS: Record<string, string> = { Geography: 'geography', 'US history': 'history' };
const DIFFICULTY: Record<string, number> = { Easy: 1, Hard: 3 };

function kept(quiz: Quiz, heading: string | undefined, c: QuizCard): KeptCard {
  const right = c.choices[c.answer];
  const flag = isFlag(right) ? right.flag : null;
  return {
    question: flag ? 'Whose flag is this?' : keepKey(c),
    answer: isFlag(right) ? countries.of(right.flag.toUpperCase())! : (c.keep?.answer ?? right),
    note: c.keep?.note ?? c.hook,
    alternatives: c.keep?.alternatives ?? [],
    subject: SUBJECTS[quiz.subject] ?? 'general',
    difficulty: DIFFICULTY[heading ?? ''] ?? 2,
    image: flag && `flag:${flag}`,
  };
}

/** Every quiz question as a card to review, by its key. */
export const keptCards = () => new Map(quizzes.flatMap((quiz) => quiz.groups.flatMap((g) => g.cards.map((c) => [keepKey(c), kept(quiz, g.heading, c)] as const))));

/** SQL that adds the quiz questions the library does not have yet. A test keeps supabase/seed/quizzes.sql equal to it. */
export function seedSql(): string {
  const text = (s: string | null) => (s === null ? 'null' : `'${s.replace(/'/g, "''")}'`);
  const rows = [...keptCards().values()].map((c) => `(${[text(c.question), text(c.answer), text(c.note), c.alternatives.length ? `array[${c.alternatives.map(text).join(', ')}]` : "'{}'::text[]", text(c.subject), c.difficulty, text(c.image)].join(', ')})`);
  return `-- The questions of the public quiz pages, for people who keep the ones they missed.
-- Written by seedSql in src/quizzes/keep.ts: after changing a quiz, run "npm test -- -u".
-- Run it after the other files here. It leaves out questions the library already has, so it can be run again.
insert into public.decks (owner_id, title, description, is_public, is_library)
select '${LIBRARY}', '${DECK}', 'Questions from the quizzes at retrivia.app/quizzes.', true, true
where not exists (select 1 from public.decks where owner_id = '${LIBRARY}' and title = '${DECK}');

insert into public.cards (deck_id, question, answer, note, alternatives, subject, difficulty, image, source, license)
select d.id, v.question, v.answer, v.note, v.alternatives, v.subject, v.difficulty, v.image, 'retrivia', ''
from public.decks d, (values
${rows.join(',\n')}
) as v(question, answer, note, alternatives, subject, difficulty, image)
where d.owner_id = '${LIBRARY}' and d.title = '${DECK}'
  and not exists (
    select 1 from public.cards c join public.decks l on l.id = c.deck_id
    where l.owner_id = '${LIBRARY}' and case when v.image is null then c.question = v.question else c.image = v.image end);
`;
}
