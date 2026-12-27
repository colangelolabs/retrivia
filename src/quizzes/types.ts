export interface FlagChoice {
  /** ISO 3166-1 alpha-2 code, the name of a file in the flag-icons package. */
  flag: string;
  /** What the flag looks like, without naming the country. */
  alt: string;
}

export const isFlag = (c: string | FlagChoice): c is FlagChoice => typeof c !== 'string';

export interface QuizCard {
  q: string;
  choices: (string | FlagChoice)[];
  /** Index of the right choice. */
  answer: number;
  why: string;
  /** A way to remember it. */
  hook: string;
  /** Pages the facts were checked against. */
  sources: string[];
  /**
   * What differs when the question is reviewed in the app, where there are no choices to pick from. Where the
   * question bank already asks the same thing in other words, `question` holds the bank's wording.
   */
  keep?: { question?: string; answer?: string; note?: string; alternatives?: string[] };
}

export interface QuizGroup {
  heading?: string;
  cards: QuizCard[];
}

export interface QuizSection {
  heading: string;
  paragraphs?: string[];
  rows?: { head: [string, string]; body: [string, string][] };
  links?: { text: string; href: string }[];
}

export interface Quiz {
  /** Last part of the address: /quizzes/<slug>. */
  slug: string;
  /** The heading a searcher sees in the results. */
  title: string;
  heading: string;
  /** The line under the heading in search results and link previews. */
  description: string;
  /** One line for the list of quizzes. */
  summary: string;
  subject: string;
  /** Day the facts were last checked, YYYY-MM-DD. */
  checked: string;
  intro: string[];
  before?: QuizSection[];
  groups: QuizGroup[];
  after?: QuizSection[];
}
