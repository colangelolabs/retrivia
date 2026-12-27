import type { Quiz } from './types';

const wiki = (page: string) => `https://en.wikipedia.org/wiki/${page}`;

export const capitals: Quiz = {
  slug: 'capital-cities-people-get-wrong',
  title: 'Capital Cities People Get Wrong: 21-Question Quiz',
  heading: 'Capital cities people get wrong',
  description: 'It isn’t Sydney, Istanbul or Toronto. 21 capitals people get wrong, why each one got the job, and one that changed in January 2026.',
  summary: 'It isn’t Sydney. 21 countries where the famous city isn’t the capital, including one that moved in 2026.',
  subject: 'Geography',
  checked: '2026-12-26',
  intro: [
    'In these countries the city you think of first is usually not the capital. Each answer says how the real one got the job, because the reason is easier to remember than the name.',
    'One of these changed in January 2026, so an older quiz will mark you wrong for the right answer.',
  ],
  groups: [
    { heading: 'The classics', cards: [
      {
        q: 'What is the capital of Australia?', choices: ['Sydney', 'Canberra', 'Melbourne'], answer: 1,
        why: 'Sydney and Melbourne both wanted it. In 1908 a site was picked between them and a new city was built there. Parliament moved in from Melbourne in 1927.',
        hook: 'Sydney can’t, Melbourne can’t, Canberra can.',
        sources: [wiki('Canberra')],
      },
      {
        q: 'What is the capital of Canada?', choices: ['Toronto', 'Montreal', 'Ottawa'], answer: 2,
        why: 'Queen Victoria chose Ottawa in 1857. Both halves of the colony could live with it, and it was far enough from the American border to defend.',
        hook: 'It sits where English-speaking Ontario meets French-speaking Quebec: a peace offering between the two.',
        sources: [wiki('Ottawa')],
      },
      {
        q: 'What is the capital of Turkey?', choices: ['Ankara', 'Istanbul', 'Izmir'], answer: 0,
        why: 'Ankara replaced Istanbul in October 1923, days before the republic was declared.',
        hook: 'Angora is the old name for Ankara. Picture an Angora goat in parliament.',
        keep: { question: 'What is the name of the capital of Turkey?' },
        sources: [wiki('Ankara')],
      },
      {
        q: 'What is the capital of Brazil?', choices: ['Rio de Janeiro', 'Brasília', 'São Paulo'], answer: 1,
        why: 'Brasília was built from nothing in about 41 months and opened on April 21, 1960. Rio had been the capital since 1763.',
        hook: 'The capital is named after the country, so you only need one word.',
        sources: [wiki('Bras%C3%ADlia')],
      },
      {
        q: 'What is the capital of Switzerland?', choices: ['Zurich', 'Geneva', 'Bern'], answer: 2,
        why: 'Bern is where the government sits. The Swiss call it the “federal city”, because no law names an official capital. Four Swiss cities are bigger.',
        hook: 'Local legend says the city was named after a bear. Bear, Bern.',
        sources: [wiki('Bern')],
      },
      {
        q: 'What is the capital of New Zealand?', choices: ['Wellington', 'Auckland', 'Christchurch'], answer: 0,
        why: 'Parliament moved from Auckland in 1865, partly because members from the far south had such a long trip north. Wellington is in the middle.',
        hook: 'A well belongs in the middle of the village.',
        sources: [wiki('Capital_of_New_Zealand')],
      },
      {
        q: 'What is the capital of Morocco?', choices: ['Casablanca', 'Marrakesh', 'Rabat'], answer: 2,
        why: 'The French moved the capital from Fez to Rabat after riots in 1912, and it stayed there at independence in 1956.',
        hook: 'Casablanca got the movie. Rabat got the government.',
        sources: [wiki('Rabat')],
      },
      {
        q: 'What is the capital of the United Arab Emirates?', choices: ['Dubai', 'Abu Dhabi', 'Sharjah'], answer: 1,
        why: 'Dubai has more people. Abu Dhabi has the president and the federal government.',
        hook: 'The capital comes first in the alphabet: Abu Dhabi, then Dubai.',
        sources: [wiki('Abu_Dhabi')],
      },
      {
        q: 'What is the capital of Vietnam?', choices: ['Ho Chi Minh City', 'Hanoi', 'Da Nang'], answer: 1,
        why: 'Hanoi became the capital of the reunified country in 1976. Ho Chi Minh City, once called Saigon, has more people.',
        hook: 'The north won the war, and the northern capital kept the job.',
        sources: [wiki('Hanoi')],
      },
    ] },
    { heading: 'Capitals on the move', cards: [
      {
        q: 'What is the capital of Nigeria?', choices: ['Lagos', 'Kano', 'Abuja'], answer: 2,
        why: 'Abuja took over from Lagos on December 12, 1991. It was chosen because it is near the center of the country and was seen as neutral between the largest ethnic groups.',
        hook: 'Lagos is at the edge, Abuja is in the middle.',
        sources: [wiki('Abuja')],
      },
      {
        q: 'What is the capital of Pakistan?', choices: ['Islamabad', 'Karachi', 'Lahore'], answer: 0,
        why: 'Karachi had the job after independence. Islamabad was built in the 1960s to take over, and Rawalpindi next door filled in while it went up.',
        hook: 'The capital is the city that was built to be one.',
        sources: [wiki('Islamabad')],
      },
      {
        q: 'What is the capital of Kazakhstan?', choices: ['Almaty', 'Astana', 'Nur-Sultan'], answer: 1,
        why: 'The capital moved from Almaty in 1997. The city was renamed Nur-Sultan in 2019 and went back to Astana in 2022.',
        hook: 'Astana means “capital city” in Kazakh.',
        sources: [wiki('Astana')],
      },
      {
        q: 'What is the capital of Myanmar?', choices: ['Naypyidaw', 'Mandalay', 'Yangon'], answer: 0,
        why: 'The government moved about 200 miles north from Yangon in November 2005. The new city’s name means “abode of the king”.',
        hook: 'Yangon? Nay. Naypyidaw.',
        sources: [wiki('Naypyidaw')],
      },
      {
        q: 'What is the capital of Tanzania?', choices: ['Dar es Salaam', 'Zanzibar City', 'Dodoma'], answer: 2,
        why: 'The move to Dodoma was announced in 1974 and became official in 1996. Many government offices are still in Dar es Salaam.',
        hook: 'Both start with D. Dodoma is the one in the middle of the country.',
        sources: [wiki('Dodoma')],
      },
      {
        q: 'What is the capital of Ivory Coast?', choices: ['Abidjan', 'Yamoussoukro', 'Bouaké'], answer: 1,
        why: 'President Félix Houphouët-Boigny moved the capital to his birthplace in 1983. Most business is still done in Abidjan.',
        hook: 'The president took the capital home with him.',
        keep: { question: "What is the capital of Côte d'Ivoire?" },
        sources: [wiki('Yamoussoukro')],
      },
      {
        q: 'What is the capital of Equatorial Guinea?', choices: ['Malabo', 'Bata', 'Ciudad de la Paz'], answer: 2,
        why: 'This is the new one. A presidential decree in January 2026 moved the capital from Malabo, on an island, to a planned city on the mainland. Government offices were given a year to follow. Older quizzes still say Malabo.',
        hook: 'The name means “City of Peace”: a quiet spot in the forest, far from the sea.',
        sources: [wiki('Ciudad_de_la_Paz'), 'https://www.africanews.com/2026/01/05/equatorial-guinea-relocates-capital/'],
      },
      {
        q: 'What is the capital of Indonesia?', choices: ['Nusantara', 'Jakarta', 'Surabaya'], answer: 1,
        why: 'It is still Jakarta. Nusantara is being built to replace it, but in May 2026 Indonesia’s constitutional court ruled that Jakarta stays the capital until a presidential decree makes the transfer.',
        hook: 'No decree, no move.',
        sources: ['https://theonlinecitizen.com/2026/05/15/indonesian-court-rules-jakarta-remains-capital-until-presidential-decree-issued'],
      },
    ] },
    { heading: 'More than one right answer', cards: [
      {
        q: 'Which city does the Dutch constitution call the capital?', choices: ['The Hague', 'Rotterdam', 'Amsterdam'], answer: 2,
        why: 'Amsterdam is the capital, but parliament, the government and the supreme court all sit in The Hague.',
        hook: 'Amsterdam has the title. The Hague has the work.',
        sources: [wiki('Capital_of_the_Netherlands')],
      },
      {
        q: 'What is the constitutional capital of Bolivia?', choices: ['Sucre', 'La Paz', 'Santa Cruz'], answer: 0,
        why: 'Sucre has the title and the supreme court. The rest of the government sits in La Paz, so you will see both given as the answer.',
        hook: 'Sucre is French for sugar: the sweet title without the power.',
        sources: [wiki('Sucre'), wiki('List_of_countries_with_multiple_capitals')],
      },
      {
        q: 'Which city holds Sri Lanka’s parliament?', choices: ['Colombo', 'Sri Jayawardenepura Kotte', 'Kandy'], answer: 1,
        why: 'Kotte, right beside Colombo, has been the legislative capital since 1982. The president and the courts are still in Colombo.',
        hook: 'When you are stuck, pick the longest name.',
        keep: { alternatives: ['Kotte'] },
        sources: [wiki('Sri_Jayawardenepura_Kotte'), wiki('List_of_countries_with_multiple_capitals')],
      },
      {
        q: 'South Africa has three capitals. Which of these isn’t one?', choices: ['Pretoria', 'Johannesburg', 'Cape Town', 'Bloemfontein'], answer: 1,
        why: 'Pretoria has the government, Cape Town has parliament and Bloemfontein has the judiciary. Johannesburg has none of them.',
        hook: 'One city for each branch of government, and nothing left for Johannesburg.',
        keep: { question: 'South Africa’s capitals are Pretoria, Cape Town and which other city?', answer: 'Bloemfontein', note: 'One city for each branch of government. Bloemfontein has the judiciary.' },
        sources: [wiki('List_of_countries_with_multiple_capitals')],
      },
    ] },
  ],
  after: [{
    heading: 'Why the big city misses out',
    paragraphs: [
      'Three reasons cover most of this list. A new site settles a fight between rivals, as in Canberra and Ottawa. A move inland puts the government nearer the middle of the country, as in Brasília, Abuja and Dodoma. Or one president wants it, as in Yamoussoukro.',
      'So when a question about a capital feels too easy, look for the smaller city in the middle.',
    ],
  }],
};
