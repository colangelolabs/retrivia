import type { Quiz } from './types';

const wiki = (page: string) => `https://en.wikipedia.org/wiki/${page}`;

export const triviaNight: Quiz = {
  slug: 'things-to-know-for-trivia-night',
  title: 'Things to Know for Trivia Night: What Gets Asked Most',
  heading: 'Things to know for trivia night',
  description: 'We counted the answers to 2,634 trivia questions to see what is worth learning first. Then try 15 answers that come up again and again.',
  summary: 'What 2,634 trivia questions ask for most, and 15 answers that keep coming up.',
  subject: 'General knowledge',
  checked: '2026-12-26',
  intro: [
    'You can’t learn everything before trivia night, so learn what gets asked. We counted the answers to 2,634 questions in the Open Trivia Database. The same answers keep coming back from different directions.',
  ],
  before: [{
    heading: 'What the questions ask for',
    rows: {
      head: ['The answer is', 'How often'],
      body: [
        ['A person', '1 in 7'],
        ['A country', '1 in 18'],
        ['A year', '1 in 19'],
        ['A number (“how many…”)', '1 in 19'],
      ],
    },
    paragraphs: [
      'The countries that came up most were Brazil, France, Japan and New Zealand, six times each. Indonesia, Italy, Russia and the United Kingdom came up five times each.',
      'This is one collection, written by volunteers, and we left out video games, board games, comics, anime and celebrities. Your host will have favorites of their own.',
    ],
  }],
  groups: [{ heading: 'One answer, three clues', cards: [
    {
      q: 'The fifth-largest country in the world. The country France shares its longest border with. The only one in the Americas that speaks Portuguese.',
      choices: ['Argentina', 'Brazil', 'Suriname'], answer: 1,
      why: 'The border is the surprise. French Guiana is part of France, and its edge with Brazil runs 730 kilometers, longer than the French border with Spain.',
      hook: 'France’s longest border is in the rainforest.',
      sources: [wiki('Brazil'), wiki('Brazil%E2%80%93France_border')],
    },
    {
      q: 'Home of the only parrot that can’t fly. Called Aotearoa in Māori. The first country to give all women the vote.',
      choices: ['New Zealand', 'Australia', 'Fiji'], answer: 0,
      why: 'The parrot is the kākāpō. The vote came in 1893.',
      hook: 'The bird that stayed on the ground and the country that went first.',
      sources: [wiki('New_Zealand'), wiki('K%C4%81k%C4%81p%C5%8D')],
    },
    {
      q: 'Home of the Komodo dragon. Where Krakatoa blew up in 1883. The country the Spice Islands belong to.',
      choices: ['The Philippines', 'Malaysia', 'Indonesia'], answer: 2,
      why: 'Krakatoa is between Java and Sumatra. The Spice Islands are the Maluku Islands, which drew Europeans for their nutmeg, mace and cloves.',
      hook: 'Dragons, volcano, spice: if it sounds like an adventure film with islands, try Indonesia.',
      sources: [wiki('Komodo_dragon'), wiki('Krakatoa'), wiki('Maluku_Islands')],
    },
    {
      q: 'Eleven time zones. The deepest lake in the world. The longest river in Europe.',
      choices: ['Canada', 'Russia', 'Kazakhstan'], answer: 1,
      why: 'The lake is Baikal and the river is the Volga.',
      hook: 'When a question says “largest” or “longest” on land, check Russia first.',
      sources: [wiki('Russia')],
    },
    {
      q: 'Where Paddington Bear comes from. Home of the Nazca Lines. Home of Machu Picchu.',
      choices: ['Bolivia', 'Mexico', 'Peru'], answer: 2,
      why: 'The books say “darkest Peru”. Michael Bond first wrote “darkest Africa”, until his agent pointed out that Africa has no bears.',
      hook: 'Paddington is a spectacled bear, and that is where they live.',
      sources: [wiki('Paddington_Bear'), wiki('Nazca_Lines'), wiki('Machu_Picchu')],
    },
    {
      q: 'The smallest country in the world. Completely surrounded by one city. Guarded by Swiss soldiers.',
      choices: ['Vatican City', 'Monaco', 'San Marino'], answer: 0,
      why: 'It is the smallest by area and by population, with under a thousand residents, and all of it is inside Rome.',
      hook: 'San Marino is also inside Italy, but it is in the hills, away from Rome.',
      keep: { alternatives: ['Vatican', 'Holy See'] },
      sources: [wiki('Vatican_City')],
    },
    {
      q: 'A red dragon on its flag. A national day on March 1. The one part of the UK missing from the Union Jack.',
      choices: ['Scotland', 'Wales', 'Northern Ireland'], answer: 1,
      why: 'March 1 is Saint David’s Day. The Union Jack combines the crosses of England, Scotland and Ireland.',
      hook: 'The dragon was left out of the Union Jack.',
      sources: [wiki('Flag_of_Wales'), wiki('Wales'), wiki('Union_Jack')],
    },
    {
      q: 'Carved David. Painted the ceiling of the Sistine Chapel. Designed the dome of St. Peter’s.',
      choices: ['Leonardo da Vinci', 'Raphael', 'Michelangelo'], answer: 2,
      why: 'He signed only one work we know of, the Pietà, which is also in St. Peter’s.',
      hook: 'Statue, ceiling, dome: if it is huge, it is Michelangelo.',
      sources: [wiki('Michelangelo')],
    },
    {
      q: 'Painted The Starry Night while staying in an asylum. Painted sunflowers for a friend’s visit. Cut his own ear.',
      choices: ['Vincent van Gogh', 'Paul Gauguin', 'Claude Monet'], answer: 0,
      why: 'The friend was Paul Gauguin, and the ear came after a quarrel with him in December 1888.',
      hook: 'Gauguin got the flowers and then the fight.',
      keep: { alternatives: ['Van Gogh'] },
      sources: [wiki('Vincent_van_Gogh')],
    },
    {
      q: 'Shakespeare’s longest play. Set at Elsinore, in Denmark. The one with Ophelia in it.',
      choices: ['Macbeth', 'Hamlet', 'King Lear'], answer: 1,
      why: 'If a Shakespeare question mentions Denmark at all, this is the answer.',
      hook: 'Macbeth is Scotland, Lear is Britain, Hamlet is Denmark.',
      sources: [wiki('Hamlet')],
    },
    {
      q: 'Number 1 on the periodic table. The most common element in the universe. Its name means “water-maker”.',
      choices: ['Oxygen', 'Helium', 'Hydrogen'], answer: 2,
      why: 'It is also the lightest. Burning it makes water, which is where the name comes from.',
      hook: 'Hydro is water, as in hydrant.',
      sources: [wiki('Hydrogen')],
    },
    {
      q: 'Named after the Sun. The second most common element in the universe. Boils at a lower temperature than any other.',
      choices: ['Helium', 'Neon', 'Hydrogen'], answer: 0,
      why: 'It was first spotted as a line in sunlight, during an eclipse in 1868. It boils at about −269 °C.',
      hook: 'Helios was the Greek Sun, and helium was found there first.',
      sources: [wiki('Helium')],
    },
    {
      q: 'About 78% of the air. Atomic number 7. In laughing gas, along with oxygen.',
      choices: ['Carbon', 'Nitrogen', 'Argon'], answer: 1,
      why: 'Most people say oxygen for the first clue, but oxygen is only about a fifth of the air.',
      hook: '7 is its number and 78 is its share of the air.',
      sources: [wiki('Nitrogen')],
    },
    {
      q: 'What your hair is made of. What your nails are made of. What a rhino’s horn is made of.',
      choices: ['Collagen', 'Bone', 'Keratin'], answer: 2,
      why: 'Feathers, hooves, claws and scales are keratin too.',
      hook: 'Rhino horn is the same stuff as a fingernail.',
      sources: [wiki('Keratin')],
    },
    {
      q: 'The heaviest organ inside your body. The one that makes bile. The one that can grow back.',
      choices: ['The liver', 'The stomach', 'The kidneys'], answer: 0,
      why: 'Watch the wording. The heaviest internal organ is the liver, but if the question leaves out “internal”, the usual answer is skin.',
      hook: 'It delivers the bile, and you can’t live without it.',
      sources: [wiki('Liver')],
    },
  ] }],
  after: [
    {
      heading: 'How to make it stick',
      paragraphs: [
        'Reading a list again feels like learning, but testing yourself works better, and it works better still with a gap between tests. Psychologists call it the testing effect.',
        'So play the round above and go again with the ones you missed. Try it once more tomorrow, and again next week.',
      ],
      links: [{ text: 'More on the testing effect', href: wiki('Testing_effect') }],
    },
  ],
};
