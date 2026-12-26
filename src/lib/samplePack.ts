import type { Question } from './game';
import { resolveImage } from './images';

// Easy questions for trying a hosted game without a Supabase project, with one picture and one tune.
let made = 0;
const q = (row: string, level: number, text: string, answer: string, more: Partial<Question> = {}): Question => ({
  id: `sample-${made++}`, row, level, text, answer, also: [], note: '', picture: null, pictureAlt: '', sound: null, credit: '', ...more,
});

// Trial copy only: just the emoji samples and one drawn picture.
export const SAMPLE_QUESTIONS: Question[] = [
  q('Rebus puzzles', 1, 'What common phrase does this picture show?', 'Sample over picture', { picture: '/sample-words.webp', pictureAlt: 'A word puzzle' }),
  q('Rebus puzzles', 2, 'What common phrase does this picture show?', 'Sample over picture', { picture: '/sample-words.webp', pictureAlt: 'A word puzzle' }),
  q('Animals', 1, 'What is a baby cat called?', 'A kitten'),
  q('Animals', 1, 'Which animal is known for its black and white stripes and looks like a horse?', 'A zebra'),
  q('Animals', 2, 'How many legs does a spider have?', 'Eight'),
  q('Animals', 2, 'What is the largest animal on Earth?', 'The blue whale'),
  q('Animals', 3, 'Which bird can fly backwards?', 'The hummingbird'),
  q('Animals', 3, 'What do you call a group of crows?', 'A murder'),
  q('Food', 1, 'Which fruit is traditionally pressed to make cider?', 'Apples'),
  q('Food', 1, 'What yellow fruit do monkeys famously eat?', 'Bananas'),
  q('Food', 2, 'What is the main ingredient of guacamole?', 'Avocado'),
  q('Food', 2, 'Which nut is used to make marzipan?', 'Almonds'),
  q('Food', 3, 'Which spice comes from the stigmas of a crocus?', 'Saffron'),
  q('Food', 3, 'What is the Japanese art of preparing raw fish slices without rice called?', 'Sashimi'),
  q('Space', 1, 'Which planet do we live on?', 'Earth'),
  q('Space', 1, 'What is the closest star to Earth?', 'The Sun'),
  q('Space', 2, 'Which planet is known as the Red Planet?', 'Mars'),
  q('Space', 2, 'Who was the first person to walk on the Moon?', 'Neil Armstrong', { also: ['Armstrong'] }),
  q('Space', 3, 'Which planet has the shortest day?', 'Jupiter', { note: 'About ten hours.' }),
  q('Space', 3, 'What is the name of the galaxy next to ours, visible to the naked eye?', 'Andromeda'),
  q('Word scramble', 1, 'Unscramble this pet: M\u00a0H\u00a0T\u00a0S\u00a0A\u00a0E\u00a0R', 'Hamster'),
  q('Word scramble', 2, 'Unscramble this kind of fruit: N\u00a0E\u00a0W\u00a0T\u00a0R\u00a0L\u00a0A\u00a0E\u00a0M\u00a0O', 'Watermelon'),
  q('Emoji puzzles', 1, 'Name this sea animal: 🐴🌊', 'Seahorse', { also: ['Sea horse'] }),
  q('Emoji puzzles', 2, 'Name this celebration: 🎂🎈🎁🎵🍫😀', 'Birthday party', { also: ['Birthday', 'A birthday'] }),
  q('Look and listen', 1, 'Which country has this flag?', 'Japan', { picture: resolveImage('flag:jp'), pictureAlt: 'A flag', credit: 'Picture: flag-icons, MIT license' }),
  q('Look and listen', 1, 'Which nursery rhyme is this?', 'Twinkle, Twinkle, Little Star', { sound: '/tv-test.wav', also: ['Baa, Baa, Black Sheep', 'The alphabet song'], note: 'All three share the tune.' }),
  q('Look and listen', 2, 'Which country has this flag?', 'Brazil', { picture: resolveImage('flag:br'), pictureAlt: 'A flag' }),
  q('Look and listen', 3, 'Which country has this flag, the only one that is not a rectangle?', 'Nepal', { picture: resolveImage('flag:np'), pictureAlt: 'A flag' }),
].filter((x) => x.row === 'Emoji puzzles' || x.row === 'Rebus puzzles');
