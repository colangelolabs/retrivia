import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { buildEnvProblem } from './src/lib/buildEnv.ts';

// assetsInlineLimit 0 keeps flag images as separate files instead of baking them into the script.
// A build stops when the environment is unfit to ship; dev and tests do not. '.' is the project root.
export default defineConfig(({ command, mode }) => {
  if (command === 'build') {
    const problem = buildEnvProblem(loadEnv(mode, '.'));
    if (problem) throw new Error(problem);
  }
  return { plugins: [react()], build: { assetsInlineLimit: 0 } };
});
