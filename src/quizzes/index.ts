import { capitals } from './capitals';
import { flags } from './flags';
import { presidents } from './presidents';
import { triviaNight } from './triviaNight';
import type { Quiz } from './types';

/** Every public quiz, in the order the list page shows them. */
export const quizzes: Quiz[] = [flags, triviaNight, capitals, presidents];
