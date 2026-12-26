import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';
import { flagCodes, flagFile, siteFiles } from '../src/quizzes/render';

const read = (path: string) => readFileSync(path, 'utf8');

/** The public quiz pages, their styles and flags, and the sitemap. Paths are relative to the project root. */
function files(): Record<string, string> {
  return {
    ...siteFiles(),
    'quizzes/quiz.css': read('src/styles.css') + read('src/quizzes/quiz.css'),
    ...Object.fromEntries(flagCodes().map((code) => [flagFile(code), read(`node_modules/flag-icons/flags/4x3/${code}.svg`)])),
  };
}

const TYPES: Record<string, string> = { css: 'text/css', html: 'text/html', svg: 'image/svg+xml', xml: 'application/xml' };

/** Writes the public pages as plain HTML beside the app, and serves them under `npm run dev`. */
export function quizPages(): Plugin {
  return {
    name: 'quiz-pages',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? '').split('?')[0].slice(1);
        const all = files();
        const name = path in all ? path : `${path}.html`;
        if (!(name in all)) return next();
        res.setHeader('Content-Type', TYPES[name.split('.').pop()!]);
        res.end(all[name]);
      });
    },
    generateBundle() {
      for (const [fileName, source] of Object.entries(files())) this.emitFile({ type: 'asset', fileName, source });
    },
  };
}
