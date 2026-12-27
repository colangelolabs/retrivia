import { describe, expect, it } from 'vitest';
import { resolveImage } from '../lib/images';
import { checkAnswer } from '../lib/match';
import { quizzes } from './index';
import { keepKey, keptCards, seedSql } from './keep';
import { answerText, cardsOf, esc, flagCodes, hubPage, quizPage, quizPath, SITE, siteFiles } from './render';

const files = siteFiles();
const pages = Object.entries(files).filter(([name]) => name.endsWith('.html'));

describe('quiz content', () => {
  it.each(quizzes.flatMap((quiz) => cardsOf(quiz).map((card) => [quiz.slug, card.q, card] as const)))('%s: %s', (_slug, _q, card) => {
    expect(card.choices.length).toBeGreaterThanOrEqual(2);
    expect(card.choices[card.answer]).toBeDefined();
    expect(new Set(card.choices.map((c) => JSON.stringify(c))).size).toBe(card.choices.length);
    expect(card.sources.length).toBeGreaterThan(0);
    for (const source of card.sources) expect(source).toMatch(/^https:\/\//);
    expect(card.q.toLowerCase()).not.toContain(answerText(card).toLowerCase().padEnd(3));
  });

  it('has a flag file for every flag it shows', () => {
    for (const code of flagCodes()) expect(resolveImage(`flag:${code}`), code).not.toBeNull();
  });

  it('does not leave the right answer in one place', () => {
    for (const quiz of quizzes) {
      const cards = cardsOf(quiz);
      const first = cards.filter((c) => c.answer === 0).length;
      expect(first / cards.length, quiz.slug).toBeGreaterThan(0.15);
      expect(first / cards.length, quiz.slug).toBeLessThan(0.6);
    }
  });
});

describe('generated pages', () => {
  it('gives every page its own title, description and address', () => {
    for (const pattern of [/<title>(.*?)<\/title>/, /<meta name="description" content="(.*?)"/, /<link rel="canonical" href="(.*?)"/]) {
      const found = pages.map(([, html]) => pattern.exec(html)?.[1]);
      expect(found).not.toContain(undefined);
      expect(new Set(found).size).toBe(pages.length);
    }
  });

  it('keeps titles and descriptions short enough to show whole in search results', () => {
    for (const quiz of quizzes) {
      expect(quiz.title.length, quiz.title).toBeLessThanOrEqual(60);
      expect(quiz.description.length, quiz.slug).toBeLessThanOrEqual(160);
    }
  });

  it('has nothing the content security policy blocks', () => {
    for (const [name, html] of pages) {
      expect(html, name).not.toMatch(/ style=| on[a-z]+=|<style/);
      for (const [tag] of html.matchAll(/<script[^>]*>/gi)) expect(tag).toMatch(/ src="\/|type="application\/ld\+json"/);
    }
  });

  it('writes structured data that parses', () => {
    for (const [, html] of pages) for (const [, json] of html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gi)) expect(JSON.parse(json)['@context']).toBe('https://schema.org');
  });

  it('puts every question and answer in the page itself', () => {
    for (const quiz of quizzes) {
      const html = files[`${quizPath(quiz).slice(1)}.html`];
      for (const card of cardsOf(quiz)) for (const text of [card.q, card.why, card.hook]) expect(html).toContain(esc(text));
    }
  });

  it('lists every quiz in the sitemap and on the list page', () => {
    for (const quiz of quizzes) {
      expect(files['sitemap.xml']).toContain(`<loc>${SITE}${quizPath(quiz)}</loc>`);
      expect(files['quizzes.html']).toContain(`href="${quizPath(quiz)}"`);
    }
  });
});

describe('keeping missed questions', () => {
  const all = quizzes.flatMap(cardsOf);

  it('gives every question a key of its own that the app can turn into a card', () => {
    expect(new Set(all.map(keepKey)).size).toBe(all.length);
    for (const c of keptCards().values()) {
      expect(c.answer, c.question).toBeTruthy();
      expect(c.question, 'needs the choices to make sense').not.toMatch(/which of these/i);
      if (c.image) expect(resolveImage(c.image), c.image).not.toBeNull();
    }
  });

  it('accepts the answer that the card itself gives', () => {
    for (const c of keptCards().values()) expect(checkAnswer(c.answer, c.answer, c.alternatives, c.question).kind, c.question).toBe('correct');
  });

  it('has the same questions in the seed file', async () => {
    await expect(seedSql()).toMatchFileSnapshot('../../supabase/seed/quizzes.sql');
  });

  it('offers it only when accounts are open', () => {
    for (const quiz of quizzes) {
      expect(quizPage(quiz, false)).not.toContain('data-do="keep"');
      expect(quizPage(quiz, true)).toContain('data-do="keep"');
      expect(quizPage(quiz, true)).not.toContain('New accounts aren’t open yet');
    }
    expect(hubPage(false)).toContain('New accounts aren’t open yet');
  });
});
