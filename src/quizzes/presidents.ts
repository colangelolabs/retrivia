import type { Quiz } from './types';

const wiki = (page: string) => `https://en.wikipedia.org/wiki/${page}`;

export const presidents: Quiz = {
  slug: 'presidents-day-trivia',
  title: 'Presidents’ Day Trivia: 20 Printable Questions and Answers',
  heading: 'Presidents’ Day trivia',
  description: '20 Presidents’ Day trivia questions, easy to hard, with answers you can reveal one at a time. Prints as a question sheet with an answer key.',
  summary: '20 questions from easy to hard, to play here or print with an answer key.',
  subject: 'US history',
  checked: '2026-12-26',
  intro: [
    'Twenty questions, easy ones first. Play them here, or print the page for a classroom or a party: it comes out as a question sheet with the answer key on its own page.',
    'In 2027, Presidents’ Day is Monday, February 15.',
  ],
  groups: [
    { heading: 'Easy', cards: [
      {
        q: 'Which president was the first to live in the White House?', choices: ['George Washington', 'John Adams', 'Thomas Jefferson'], answer: 1,
        why: 'John Adams moved in on November 1, 1800. George Washington never lived there.',
        hook: 'Washington got the city. Adams got the house.',
        sources: [wiki('White_House')],
      },
      {
        q: 'Which president is the teddy bear named after?', choices: ['Theodore Roosevelt', 'William Howard Taft', 'Franklin D. Roosevelt'], answer: 0,
        why: 'On a hunt in Mississippi in 1902, his guides tied a bear to a tree for him and he would not shoot it. A newspaper cartoon made the story famous.',
        hook: 'Teddy was his nickname, and he is said to have disliked it.',
        sources: [wiki('Teddy_bear')],
      },
      {
        q: 'Who is the only president to be elected four times?', choices: ['George Washington', 'Ronald Reagan', 'Franklin D. Roosevelt'], answer: 2,
        why: 'He won in 1932, 1936, 1940 and 1944. The limit of two elected terms came in 1951.',
        hook: 'Franklin has the four: FDR, first letter F.',
        sources: [wiki('Franklin_D._Roosevelt')],
      },
      {
        q: 'Who was the tallest president?', choices: ['Lyndon B. Johnson', 'Abraham Lincoln', 'Barack Obama'], answer: 1,
        why: 'Lincoln was 6 feet 4 inches. The shortest was James Madison, at 5 feet 4 inches.',
        hook: 'Tallest and shortest are exactly a foot apart.',
        sources: [wiki('Heights_of_presidents_and_presidential_candidates_of_the_United_States')],
      },
      {
        q: 'Who is the only president to resign?', choices: ['Richard Nixon', 'Andrew Johnson', 'Bill Clinton'], answer: 0,
        why: 'Nixon left office on August 9, 1974, during the Watergate scandal.',
        hook: 'Johnson and Clinton were impeached and stayed. Nixon left before the vote.',
        sources: [wiki('List_of_presidents_of_the_United_States'), wiki('Gerald_Ford')],
      },
      {
        q: 'On Mount Rushmore, who is next to George Washington?', choices: ['Abraham Lincoln', 'Theodore Roosevelt', 'Thomas Jefferson'], answer: 2,
        why: 'From left to right it is Washington, Jefferson, Theodore Roosevelt and Lincoln. Jefferson was meant to be on Washington’s other side, but the rock there was no good.',
        hook: 'The first three are in order of office. Lincoln is out of line at the end.',
        sources: [wiki('Mount_Rushmore')],
      },
      {
        q: 'In which state were the most presidents born?', choices: ['Ohio', 'Virginia', 'New York'], answer: 1,
        why: 'Eight were born in Virginia, including four of the first five. Ohio is next with seven.',
        hook: 'Only one of the first five was born somewhere else: John Adams, in Massachusetts.',
        sources: [wiki('List_of_presidents_of_the_United_States_by_home_state')],
      },
    ] },
    { heading: 'Medium', cards: [
      {
        q: 'What does federal law call Presidents’ Day?', choices: ['Washington and Lincoln Day', 'Presidents’ Day', 'Washington’s Birthday'], answer: 2,
        why: 'The federal holiday is still officially Washington’s Birthday. “Presidents’ Day” is the everyday name, and the one many states use.',
        hook: 'It is the birthday that is never on the birthday. The next question has the reason.',
        sources: [wiki('Presidents%27_Day')],
      },
      {
        q: 'How often does the holiday fall on Washington’s actual birthday, February 22?', choices: ['Never', 'About every seven years', 'Only in leap years'], answer: 0,
        why: 'It is always the third Monday in February, and a third Monday can only be the 15th to the 21st.',
        hook: 'It misses by a day at best.',
        sources: [wiki('Presidents%27_Day')],
      },
      {
        q: 'Four presidents were born in February. Which of these is one of them?', choices: ['John F. Kennedy', 'Ronald Reagan', 'Jimmy Carter'], answer: 1,
        why: 'Reagan was born on February 6, 1911. The others are William Henry Harrison (the 9th), Abraham Lincoln (the 12th) and George Washington (the 22nd).',
        hook: 'Two famous for the holiday, one for the shortest term, one from Hollywood.',
        sources: ['https://www.deseret.com/u-s-world/2023/2/9/23584150/which-presidents-were-born-in-february'],
      },
      {
        q: 'Who was the youngest person to become president?', choices: ['John F. Kennedy', 'Barack Obama', 'Theodore Roosevelt'], answer: 2,
        why: 'Theodore Roosevelt was 42 when William McKinley was assassinated. Kennedy, at 43, was the youngest to be elected.',
        hook: 'Listen for the verb: Roosevelt became, Kennedy was elected.',
        sources: [wiki('List_of_presidents_of_the_United_States_by_age')],
      },
      {
        q: 'Which of these faces on US bills was never president?', choices: ['Alexander Hamilton', 'Andrew Jackson', 'Ulysses S. Grant'], answer: 0,
        why: 'Hamilton, on the $10 bill, was the first secretary of the treasury. The other face that was never president is Benjamin Franklin, on the $100.',
        hook: 'The two bills without a president are the 10 and the 100: a one followed by zeros.',
        sources: [wiki('United_States_ten-dollar_bill')],
      },
      {
        q: 'Who was the first president to serve two terms that weren’t back to back?', choices: ['Theodore Roosevelt', 'Grover Cleveland', 'Donald Trump'], answer: 1,
        why: 'Cleveland was the 22nd and the 24th president. Donald Trump, the 45th and 47th, was the second to do it.',
        hook: 'Those two are counted twice, which is why 47 presidencies have only had 45 people in them.',
        sources: [wiki('List_of_presidents_of_the_United_States')],
      },
      {
        q: 'Which two presidents died on the same day, July 4, 1826?', choices: ['Washington and Adams', 'Jefferson and Madison', 'Adams and Jefferson'], answer: 2,
        why: 'It was exactly 50 years after the Declaration of Independence was adopted. James Monroe also died on a July 4, in 1831.',
        hook: 'The second and third presidents went together.',
        sources: ['https://www.nps.gov/articles/000/on-presidential-births-and-deaths.htm', wiki('John_Adams')],
      },
    ] },
    { heading: 'Hard', cards: [
      {
        q: 'Who became president without ever winning an election for president or vice president?', choices: ['Gerald Ford', 'Lyndon B. Johnson', 'Chester A. Arthur'], answer: 0,
        why: 'Ford was picked to replace a vice president who resigned, then took over when the president resigned too.',
        hook: 'Two resignations, no elections.',
        sources: [wiki('Gerald_Ford')],
      },
      {
        q: 'Which president served the shortest time?', choices: ['James A. Garfield', 'William Henry Harrison', 'Zachary Taylor'], answer: 1,
        why: 'Harrison died 31 days after taking office in 1841.',
        hook: 'One month, and the longest day count a month can have.',
        sources: [wiki('List_of_presidents_of_the_United_States')],
      },
      {
        q: 'Which president later became chief justice of the Supreme Court?', choices: ['John Quincy Adams', 'Benjamin Harrison', 'William Howard Taft'], answer: 2,
        why: 'Taft was president from 1909 to 1913 and chief justice from 1921 to 1930. Nobody else has done both.',
        hook: 'Taft took both.',
        sources: [wiki('William_Howard_Taft')],
      },
      {
        q: 'Which president’s first language was not English?', choices: ['Martin Van Buren', 'Dwight D. Eisenhower', 'Herbert Hoover'], answer: 0,
        why: 'Van Buren grew up speaking Dutch in New York State. He is the only one.',
        hook: 'The “Van” in Van Buren is the clue.',
        sources: [wiki('Martin_Van_Buren')],
      },
      {
        q: 'Who is the only president with a PhD?', choices: ['Thomas Jefferson', 'Barack Obama', 'Woodrow Wilson'], answer: 2,
        why: 'Wilson earned his at Johns Hopkins University in 1886.',
        hook: 'Professor Wilson: he taught before he ran for anything.',
        sources: ['https://www.wilsoncenter.org/about-woodrow-wilson', wiki('Woodrow_Wilson')],
      },
      {
        q: 'Who is the only president who never married?', choices: ['Grover Cleveland', 'James Buchanan', 'James Madison'], answer: 1,
        why: 'Buchanan’s niece, Harriet Lane, served as hostess at the White House.',
        hook: 'B for Buchanan, B for bachelor.',
        sources: [wiki('James_Buchanan')],
      },
    ] },
  ],
};
