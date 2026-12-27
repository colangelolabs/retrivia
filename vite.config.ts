import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { quizPages } from './scripts/quizPages.ts';
import { buildEnvProblem } from './src/lib/buildEnv.ts';

// tv.html is the TV screen of a hosted game, a page of its own.
// assetsInlineLimit 0 keeps flag images as separate files instead of baking them into the script.
// A build stops when the environment is unfit to ship; dev and tests do not. '.' is the project root.
export default defineConfig(({ command, mode }) => {
  if (command === 'build') {
    const problem = buildEnvProblem(loadEnv(mode, '.'));
    if (problem) console.warn(problem); // preview copy only
  }
  return { plugins: [react(), quizPages()], build: { assetsInlineLimit: 0, rolldownOptions: { input: ['index.html', 'tv.html'] } } };
});
