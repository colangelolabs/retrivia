import { renderToStaticMarkup } from 'react-dom/server';
import { Logo } from '../Logo';
import { quizzes } from './index';
import { keepKey } from './keep';
import { isFlag, type FlagChoice, type Quiz, type QuizCard, type QuizSection } from './types';

export const SITE = 'https://retrivia.app';
const HUB = '/quizzes';
const HUB_TITLE = 'Free Trivia Quizzes With Answers';
const HUB_DESCRIPTION = 'Short trivia quizzes to play in your browser, with no account. Every answer comes with the reason behind it and a way to remember it.';

/**
 * Whether anyone can make an account. Turning it on makes the end of a quiz offer to keep the missed questions,
 * and changes what the pages say about accounts. Run supabase/seed/quizzes.sql before that.
 */
export const SIGN_UPS_OPEN: boolean = true;

const LETTERS = 'ABCD';

export const quizPath = (q: Quiz) => `${HUB}/${q.slug}`;
export const cardsOf = (q: Quiz) => q.groups.flatMap((g) => g.cards);
export const flagCodes = () => [...new Set(quizzes.flatMap(cardsOf).flatMap((c) => c.choices).filter(isFlag).map((c) => c.flag))].sort();
export const flagFile = (code: string) => `quizzes/flags/${code}.svg`;

export function esc(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** JSON-LD is data, so the content security policy lets it sit in the page. "<" is escaped so no text can close the tag. */
const jsonLd = (data: object) => `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', ...data }).replace(/</g, '\\u003c')}</script>`;

function page({ path, title, description, head = '', body }: { path: string; title: string; description: string; head?: string; body: string }) {
  const url = SITE + path;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}" />
<link rel="canonical" href="${url}" />
<meta name="theme-color" content="#FAF9F7" media="(prefers-color-scheme: light)" />
<meta name="theme-color" content="#1C1A22" media="(prefers-color-scheme: dark)" />
<meta property="og:type" content="website" />
<meta property="og:site_name" content="Retrivia" />
<meta property="og:title" content="${esc(title)}" />
<meta property="og:description" content="${esc(description)}" />
<meta property="og:url" content="${url}" />
<meta property="og:image" content="${SITE}/og.png" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta property="og:image:alt" content="Retrivia: remember the trivia you learn" />
<meta name="twitter:card" content="summary_large_image" />
<link rel="icon" href="/favicon.svg" type="image/svg+xml" />
<link rel="apple-touch-icon" href="/apple-touch-icon.png?v=2" />
<link rel="stylesheet" href="/quizzes/quiz.css" />
${head}</head>
<body>
<div class="wrap">
<header class="top">
<a class="brand" href="/">${renderToStaticMarkup(Logo())}</a>
<nav aria-label="Site"><a href="${HUB}"${path === HUB ? ' aria-current="page"' : ''}>Quizzes</a></nav>
</header>
${body}
<footer class="foot"><a href="/#credits">Question and image credits</a> · <a href="/#privacy">Privacy</a></footer>
</div>
</body>
</html>
`;
}

function choice(c: string | FlagChoice, i: number) {
  if (!isFlag(c)) return `<button type="button" class="btn" data-choice="${i}">${esc(c)}</button>`;
  return `<button type="button" class="btn flag" data-choice="${i}"><img src="/${flagFile(c.flag)}" width="160" height="120" alt="${esc(c.alt)}" /><span>${LETTERS[i]}</span></button>`;
}

export function answerText(c: QuizCard) {
  const right = c.choices[c.answer];
  return isFlag(right) ? LETTERS[c.answer] : right;
}

const card = (c: QuizCard, n: number) => `<li class="qcard" data-answer="${c.answer}" data-keep="${esc(keepKey(c))}">
<p class="count">${n}</p>
<h3 class="question${c.q.length > 80 ? ' long' : ''}">${esc(c.q)}</h3>
<div class="choices${c.choices.some(isFlag) ? ' flags' : ''}">${c.choices.map(choice).join('')}</div>
<p class="verdict" role="status"></p>
<details><summary>Show the answer</summary>
<div class="answer"><p class="a">${esc(answerText(c))}</p>
<p>${esc(c.why)}</p>
<p class="tip"><b>Remember it:</b> ${esc(c.hook)}</p></div>
</details>
</li>`;

function section(s: QuizSection) {
  const rows = s.rows && `<table><thead><tr>${s.rows.head.map((h) => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${s.rows.body.map(([a, b]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join('')}</tbody></table>`;
  return `<section class="panel"><h2>${esc(s.heading)}</h2>
${rows ?? ''}${(s.paragraphs ?? []).map((p) => `<p>${esc(p)}</p>`).join('\n')}
${(s.links ?? []).map((l) => `<p><a href="${esc(l.href)}">${esc(l.text)}</a></p>`).join('\n')}</section>`;
}

const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });

function sourceName(url: string) {
  const { hostname, pathname } = new URL(url);
  const host = hostname.replace(/^(www|en)\./, '');
  return host === 'wikipedia.org' ? `Wikipedia: ${decodeURIComponent(pathname.split('/').pop()!).replace(/_/g, ' ')}` : host;
}

const quizList = (list: Quiz[]) => `<ul class="quizlist">${list.map((q) => `<li><a class="item" href="${quizPath(q)}"><span class="q">${esc(q.heading)}</span><span class="a">${esc(q.summary)}</span></a></li>`).join('')}</ul>`;

const about = (open: boolean) => `<section class="panel"><h2>What Retrivia is</h2><p>Retrivia is an app for remembering trivia. It asks you each question again around the time you would forget it, and waits longer each time you get it right. ${open ? 'It is free, and so are these quizzes, which need no account.' : 'New accounts aren’t open yet, but these quizzes are free to play.'}</p></section>`;

/** Shown only when questions were missed. quiz.js fills in how many. */
const offer = `<div class="offer" hidden><h3></h3>
<p>Retrivia can ask you these again: soon at first, then further apart each time you get them right. That takes a free account, which is an email address and no password.</p>
<button type="button" class="btn quiet" data-do="keep"></button>
<p class="credit">Nothing is saved unless you press this.</p></div>`;

export function quizPage(quiz: Quiz, open = SIGN_UPS_OPEN) {
  const cards = cardsOf(quiz);
  const path = quizPath(quiz);
  const sources = [...new Set(cards.flatMap((c) => c.sources))];
  const crumbs = jsonLd({
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Quizzes', item: SITE + HUB },
      { '@type': 'ListItem', position: 2, name: quiz.heading },
    ],
  });
  // Flashcard markup needs questions and answers that make sense as text, which "Which of these flags" does not.
  const flashcards = cards.some((c) => c.choices.some(isFlag)) ? '' : jsonLd({
    '@type': 'Quiz',
    about: { '@type': 'Thing', name: quiz.heading },
    educationalAlignment: [{ '@type': 'AlignmentObject', alignmentType: 'educationalSubject', targetName: quiz.subject }],
    hasPart: cards.map((c) => ({ '@type': 'Question', eduQuestionType: 'Flashcard', text: c.q, acceptedAnswer: { '@type': 'Answer', text: answerText(c) } })),
  });
  let n = 0;
  return page({
    path, title: quiz.title, description: quiz.description,
    head: `${crumbs}\n${flashcards}\n<script src="/quizzes/quiz.js" defer></script>\n`,
    body: `<main class="stack">
<div class="intro"><h1>${esc(quiz.heading)}</h1>
${quiz.intro.map((p) => `<p>${esc(p)}</p>`).join('\n')}</div>
${(quiz.before ?? []).map(section).join('\n')}
<div class="quiz stack">
<p class="score" role="status" hidden></p>
<div class="tools" hidden><button type="button" class="btn quiet" data-do="reveal">Show every answer</button><button type="button" class="btn quiet" data-do="print">Print with answer key</button></div>
${quiz.groups.map((g) => {
  const items = g.cards.map((c) => card(c, ++n)).join('\n');
  return `<h2>${esc(g.heading ?? 'The quiz')}</h2>\n<ol class="cards">${items}</ol>`;
}).join('\n')}
<section class="panel finish" hidden><h2></h2><p></p><ul class="missed"></ul><button type="button" class="btn primary" data-do="again"></button>${open ? offer : ''}</section>
</div>
${(quiz.after ?? []).map(section).join('\n')}
<section class="more"><h2>More quizzes</h2>${quizList(quizzes.filter((q) => q !== quiz))}</section>
${about(open)}
<details class="sources"><summary>Where the answers were checked</summary>
<p>Last checked ${day(quiz.checked)}.</p>
<ul>${sources.map((s) => `<li><a href="${esc(s)}">${esc(sourceName(s))}</a></li>`).join('')}</ul></details>
</main>`,
  });
}

export const hubPage = (open = SIGN_UPS_OPEN) => page({
  path: HUB, title: HUB_TITLE, description: HUB_DESCRIPTION,
  body: `<main class="stack">
<div class="intro"><h1>Trivia quizzes</h1><p>Play in your browser, with no account. Every answer comes with the reason behind it and a way to remember it.</p></div>
${quizList(quizzes)}
${about(open)}
</main>`,
});

export function sitemap() {
  const urls = [{ loc: '/' }, { loc: HUB }, ...quizzes.map((q) => ({ loc: quizPath(q), lastmod: q.checked }))];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `<url><loc>${SITE}${u.loc}</loc>${'lastmod' in u ? `<lastmod>${u.lastmod}</lastmod>` : ''}</url>`).join('\n')}
</urlset>
`;
}

/** Every generated text file, by its place in the built site. */
export const siteFiles = (): Record<string, string> => ({
  'quizzes.html': hubPage(),
  ...Object.fromEntries(quizzes.map((q) => [`${quizPath(q).slice(1)}.html`, quizPage(q)])),
  'sitemap.xml': sitemap(),
});
