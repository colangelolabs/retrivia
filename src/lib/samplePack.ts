import type { Question } from './game';
import { resolveImage } from './images';

// Easy questions for trying a hosted game without a Supabase project, with one picture and one tune.
let made = 0;
const q = (row: string, level: number, text: string, answer: string, more: Partial<Question> = {}): Question => ({
  id: `sample-${made++}`, row, level, text, answer, also: [], note: '', picture: null, pictureAlt: '', sound: null, credit: '', ...more,
});

const DRAWN = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHhtbG5zOnhsaW5rPSJodHRwOi8vd3d3LnczLm9yZy8xOTk5L3hsaW5rIiB3aWR0aD0iMTIwMCIgaGVpZ2h0PSI2NDAiIHZpZXdCb3g9IjAgMCAxMjAwIDY0MCIgZmlsbD0iIzE2MTIxYyI+PHJlY3Qgd2lkdGg9IjEyMDAiIGhlaWdodD0iNjQwIiBmaWxsPSIjZmZmZGY4Ii8+PGRlZnM+PHBhdGggaWQ9ImM2NSIgZD0iTTE5IDAgMjc1IC03MTBINDU1TDcxMSAwSDU1M0w1MDEgLTE1MUgyMjhMMTc2IDBaTTI3MSAtMjc2SDQ1OUwzNjUgLTU1MFoiLz48cGF0aCBpZD0iYzY3IiBkPSJNMzc1IDE2UTI3OCAxNiAyMDIgLTI4UTEyNyAtNzIgODQgLTE1NVE0MiAtMjM4IDQyIC0zNTRRNDIgLTQ2NyA4MyAtNTUwUTEyNCAtNjM0IDIwMCAtNjgwUTI3NiAtNzI2IDM3OCAtNzI2UTUxNyAtNzI2IDU5NCAtNjU4UTY3MiAtNTg5IDY5NCAtNDYyTDUzNiAtNDU2UTUyNCAtNTIzIDQ4NCAtNTYwUTQ0NCAtNTk4IDM3OCAtNTk4UTMyMSAtNTk4IDI4MSAtNTY4UTI0MSAtNTM4IDIyMCAtNDgzUTE5OSAtNDI4IDE5OSAtMzU0UTE5OSAtMjc5IDIyMCAtMjI0UTI0MiAtMTcwIDI4MiAtMTQxUTMyMiAtMTEyIDM3NyAtMTEyUTQ0OSAtMTEyIDQ4OCAtMTUyUTUyOCAtMTkzIDUzOCAtMjY1TDY5NyAtMjU5UTY4MyAtMTcyIDY0MiAtMTExUTYwMSAtNTAgNTM0IC0xN1E0NjggMTYgMzc1IDE2WiIvPjxwYXRoIGlkPSJjNjkiIGQ9Ik03NCAwVi03MTBINTY4Vi01ODJIMjI2Vi00MTlINTU2Vi0yOTNIMjI2Vi0xMjhINTc2VjBaIi8+PHBhdGggaWQ9ImM3MyIgZD0iTTc0IDBWLTcxMEgyMjZWMFoiLz48cGF0aCBpZD0iYzc2IiBkPSJNNzQgMFYtNzEwSDIyNlYtNDFMMTQyIC0xMjhINTUzVjBaIi8+PHBhdGggaWQ9ImM3NyIgZD0iTTc0IDBWLTcxMEgyNzdMNDU4IC0xOTNMNjM4IC03MTBIODQxVjBINjg5Vi00NjBMNTIyIC0ySDM5MkwyMjYgLTQ2MFYwWiIvPjxwYXRoIGlkPSJjODAiIGQ9Ik03NCAwVi03MTBIMzU4UTQ4NiAtNzEwIDU1OCAtNjQ4UTYzMSAtNTg2IDYzMSAtNDc4UTYzMSAtNDA3IDU5OCAtMzU0UTU2NiAtMzAyIDUwNCAtMjc0UTQ0MyAtMjQ1IDM1OCAtMjQ1SDIyNlYwWk0yMjYgLTM3M0gzNDlRNDA5IC0zNzMgNDQyIC00MDBRNDc1IC00MjYgNDc1IC00NzhRNDc1IC01MjkgNDQyIC01NTZRNDEwIC01ODIgMzQ5IC01ODJIMjI2WiIvPjxwYXRoIGlkPSJjODIiIGQ9Ik03NCAwVi03MTBIMzg1UTQ2MyAtNzEwIDUyMCAtNjg0UTU3OCAtNjU4IDYwOSAtNjEwUTY0MCAtNTYzIDY0MCAtNDk4UTY0MCAtNDQ5IDYyMCAtNDExUTU5OSAtMzczIDU2NCAtMzQ5UTUyOCAtMzI1IDQ4MiAtMzE5TDQ3OSAtMzI4UTU1MCAtMzI4IDU4NyAtMjk4UTYyNCAtMjY3IDYyOSAtMjA0TDY0NyAwSDQ5Mkw0NzkgLTE4MFE0NzYgLTIyMSA0NTQgLTI0MFE0MzEgLTI2MCAzNzcgLTI2MEgyMjZWMFpNMjI2IC0zODdIMzY4UTQyMyAtMzg3IDQ1NCAtNDEyUTQ4NCAtNDM4IDQ4NCAtNDg1UTQ4NCAtNTMzIDQ1MyAtNTU4UTQyMiAtNTgyIDM2MyAtNTgySDIyNloiLz48cGF0aCBpZD0iYzgzIiBkPSJNMzU1IDE2UTI2MyAxNiAxOTcgLTE1UTEzMSAtNDYgOTQgLTEwMlE1NyAtMTU4IDUyIC0yMzRMMjA1IC0yNDFRMjExIC0xOTkgMjMwIC0xNzBRMjQ4IC0xNDAgMjgwIC0xMjVRMzExIC0xMTAgMzU3IC0xMTBRMzk1IC0xMTAgNDIyIC0xMTlRNDQ4IC0xMjggNDYyIC0xNDZRNDc2IC0xNjUgNDc2IC0xOTJRNDc2IC0yMTcgNDY0IC0yMzZRNDUyIC0yNTQgNDE4IC0yNzBRMzg0IC0yODUgMzE4IC0zMDBRMjI3IC0zMjEgMTcyIC0zNDdRMTE2IC0zNzMgOTEgLTQxMlE2NiAtNDUyIDY2IC01MTJRNjYgLTU3NiA5OCAtNjI0UTEyOSAtNjcyIDE4OSAtNjk5UTI0OSAtNzI2IDMzMiAtNzI2UTQyMCAtNzI2IDQ4MSAtNjk1UTU0MiAtNjY0IDU3NiAtNjEwUTYxMSAtNTU2IDYxOCAtNDg2TDQ2NiAtNDc4UTQ2MyAtNTE1IDQ0NiAtNTQyUTQyOSAtNTcwIDQwMCAtNTg1UTM3MSAtNjAwIDMzMCAtNjAwUTI3OCAtNjAwIDI0OCAtNTc3UTIxOSAtNTU0IDIxOSAtNTE3UTIxOSAtNDkxIDIzMiAtNDc0UTI0NiAtNDU2IDI3OCAtNDQzUTMwOSAtNDMwIDM2NyAtNDE4UTQ2NiAtMzk4IDUyNCAtMzY4UTU4MSAtMzM3IDYwNSAtMjk1UTYyOSAtMjUzIDYyOSAtMTk5UTYyOSAtMTMzIDU5NiAtODRRNTYyIC0zNiA1MDAgLTEwUTQzOSAxNiAzNTUgMTZaIi8+PHBhdGggaWQ9ImM4NCIgZD0iTTIyMyAwVi01ODJIMTFWLTcxMEg1ODlWLTU4MkgzNzZWMFoiLz48cGF0aCBpZD0iYzg1IiBkPSJNMzUyIDE2UTI2MiAxNiAxOTYgLTE3UTEzMSAtNTAgOTUgLTExMlE1OSAtMTczIDU5IC0yNTZWLTcxMEgyMTFWLTI1NlEyMTEgLTE4NyAyNDggLTE1MFEyODQgLTExMiAzNTIgLTExMlE0MjAgLTExMiA0NTYgLTE1MFE0OTIgLTE4NyA0OTIgLTI1NlYtNzEwSDY0NFYtMjU2UTY0NCAtMTczIDYwOCAtMTEyUTU3MyAtNTAgNTA3IC0xN1E0NDEgMTYgMzUyIDE2WiIvPjxjbGlwUGF0aCBpZD0ibCI+PHBhdGggZD0iTTAgMEgxMjAwVjQ1MEgweiIvPjwvY2xpcFBhdGg+PC9kZWZzPjxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDYwMCAxOTApc2NhbGUoMC4yIDAuMil0cmFuc2xhdGUoLTIxMDQuNSAzNTUpIj48dXNlIHhsaW5rOmhyZWY9IiNjODMiIHg9IjAiLz48dXNlIHhsaW5rOmhyZWY9IiNjNjUiIHg9IjY4MSIvPjx1c2UgeGxpbms6aHJlZj0iI2M3NyIgeD0iMTQxMSIvPjx1c2UgeGxpbms6aHJlZj0iI2M4MCIgeD0iMjMyNiIvPjx1c2UgeGxpbms6aHJlZj0iI2M3NiIgeD0iMjk5OCIvPjx1c2UgeGxpbms6aHJlZj0iI2M2OSIgeD0iMzU4NyIvPjwvZz48cGF0aCBmaWxsPSJub25lIiBzdHJva2U9IiMxYzU0ZDYiIHN0cm9rZS13aWR0aD0iMTIiIGQ9Ik0yNTAgMzIwSDk1MCIvPjxnIGNsaXAtcGF0aD0idXJsKCNsKSI+PGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoNjAwIDQ1MClzY2FsZSgwLjIgMC4yKXRyYW5zbGF0ZSgtMjE2My41IDM1NSkiPjx1c2UgeGxpbms6aHJlZj0iI2M4MCIgeD0iMCIvPjx1c2UgeGxpbms6aHJlZj0iI2M3MyIgeD0iNjcyIi8+PHVzZSB4bGluazpocmVmPSIjYzY3IiB4PSI5NzIiLz48dXNlIHhsaW5rOmhyZWY9IiNjODQiIHg9IjE3MDYiLz48dXNlIHhsaW5rOmhyZWY9IiNjODUiIHg9IjIzMDUiLz48dXNlIHhsaW5rOmhyZWY9IiNjODIiIHg9IjMwMDgiLz48dXNlIHhsaW5rOmhyZWY9IiNjNjkiIHg9IjM3MDUiLz48L2c+PC9nPjwvc3ZnPg==';
// Trial copy only: just the emoji samples and one drawn picture.
export const SAMPLE_QUESTIONS: Question[] = [
  q('Rebus puzzles', 1, 'What common phrase does this picture show?', 'Sample over picture', { picture: DRAWN, pictureAlt: 'A word puzzle' }),
  q('Rebus puzzles', 2, 'What common phrase does this picture show?', 'Sample over picture', { picture: DRAWN, pictureAlt: 'A word puzzle' }),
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
