/** Subjects a question can belong to. The ids match the check constraint in supabase/schema.sql. */
export const SUBJECTS = [
  { id: 'general', name: 'General knowledge' },
  { id: 'geography', name: 'Geography' },
  { id: 'history', name: 'History' },
  { id: 'science', name: 'Science and nature' },
  { id: 'technology', name: 'Technology' },
  { id: 'math', name: 'Maths' },
  { id: 'literature', name: 'Books' },
  { id: 'arts', name: 'Art and theatre' },
  { id: 'music', name: 'Music' },
  { id: 'film-tv', name: 'Film and TV' },
  { id: 'games', name: 'Games' },
  { id: 'sports', name: 'Sports' },
  { id: 'pop-culture', name: 'Pop culture' },
  { id: 'society', name: 'Politics and society' },
  { id: 'mythology', name: 'Mythology' },
] as const;

export type SubjectId = (typeof SUBJECTS)[number]['id'];
export const subjectName = (id: string) => SUBJECTS.find((s) => s.id === id)?.name ?? id;

export const DIFFICULTIES = [
  { id: 1, name: 'Easy' },
  { id: 2, name: 'Medium' },
  { id: 3, name: 'Hard' },
] as const;
export const difficultyName = (d: number) => DIFFICULTIES.find((x) => x.id === d)?.name ?? 'Medium';

/** Credit line for questions that came from an outside source. */
export function sourceCredit(source: string, license: string): string {
  if (source === 'opentdb') return 'Question from the Open Trivia Database, CC BY-SA 4.0';
  if (source === 'retrivia') return '';
  return source !== 'user' && license ? `Source: ${source}, ${license}` : '';
}
