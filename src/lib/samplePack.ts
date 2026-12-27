import type { Question } from './game';
import { resolveImage } from './images';

// Easy questions for trying a hosted game without a Supabase project, with one picture and one tune.
let made = 0;
const q = (row: string, level: number, text: string, answer: string, more: Partial<Question> = {}): Question => ({
  id: `sample-${made++}`, row, level, text, answer, also: [], note: '', picture: null, pictureAlt: '', sound: null, credit: '', ...more,
});

export const SAMPLE_QUESTIONS: Question[] = [
  q('Animals', 1, 'What is a baby cat called?', 'A kitten'),
  q('Long questions', 1, 'This animal sleeps for up to twenty hours a day, eats almost nothing but the leaves of a single kind of tree, carries its young in a pouch and then on its back, and is often called a bear although it is not one at all. It lives wild in only one country, where it is a national symbol. What is it?', 'A koala, which is a marsupial and not a bear, whatever people call it', { also: ['koala'] }),
  q('Long questions', 2, 'Which country, with more lakes than all other countries together, two official languages, ten provinces and three territories, and a leaf on its flag, has the longest coastline in the world?', 'Canada'),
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
  q('Word scramble', 1, 'Unscramble this color: G\u00a0N\u00a0O\u00a0R\u00a0E\u00a0A', 'Orange'),
  q('Word scramble', 2, 'Unscramble this thing you might see in a storm: N\u00a0G\u00a0T\u00a0H\u00a0I\u00a0L\u00a0I\u00a0G\u00a0N', 'Lightning'),
  q('Word scramble', 3, 'Unscramble this musical instrument: P\u00a0O\u00a0X\u00a0E\u00a0S\u00a0H\u00a0N\u00a0A\u00a0O', 'Saxophone'),
  q('Word scramble', 3, 'Unscramble this kind of dinosaur: G\u00a0U\u00a0T\u00a0S\u00a0O\u00a0S\u00a0R\u00a0S\u00a0A\u00a0E\u00a0U', 'Stegosaurus'),
  q('Emoji puzzles', 1, 'Name this sea animal: 🌊🐴', 'Seahorse', { also: ['Sea horse'] }),
  q('Emoji puzzles', 2, 'Name this celebration: 🎂🎈🎁🎵🍫😀', 'Birthday party', { also: ['Birthday', 'A birthday'] }),
  q('Look and listen', 1, 'Which country has this flag?', 'Japan', { picture: resolveImage('flag:jp'), pictureAlt: 'A flag', credit: 'Picture: flag-icons, MIT license' }),
  q('Look and listen', 1, 'Which nursery rhyme is this?', 'Twinkle, Twinkle, Little Star', { sound: '/tv-test.wav', also: ['Baa, Baa, Black Sheep', 'The alphabet song'], note: 'All three share the tune.' }),
  q('Look and listen', 2, 'Which country has this flag?', 'Brazil', { picture: resolveImage('flag:br'), pictureAlt: 'A flag' }),
  q('Look and listen', 3, 'Which country has this flag, the only one that is not a rectangle?', 'Nepal', { picture: resolveImage('flag:np'), pictureAlt: 'A flag' }),
  q('Closest guess', 1, 'How many people live in Iceland?', 'About 398,000', { note: 'Statistics Iceland, September 2026.', closest: { number: 397700, unit: 'people' } }),
  q('Closest guess', 1, 'In what year did the Titanic sink?', '1912', { closest: { number: 1912, unit: 'year' } }),
  q('Closest guess', 2, 'How many people live in Japan?', 'About 123 million', { note: 'The 2025 census.', closest: { number: 123050000, unit: 'people' } }),
  q('Closest guess', 2, 'How big is Central Park in New York, in acres?', '843', { closest: { number: 843, unit: 'acres' } }),
  q('Closest guess', 3, 'In what year did the Berlin Wall open?', '1989', { closest: { number: 1989, unit: 'year' } }),
  q('Closest guess', 3, 'How many rooms are in the White House residence?', '132', { closest: { number: 132, unit: 'rooms' } }),
];
