import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// assetsInlineLimit 0 keeps flag images as separate files instead of baking them into the script.
export default defineConfig(() => {
  return { plugins: [react()], build: { assetsInlineLimit: 0, rolldownOptions: { input: ['index.html', 'tv.html'] } } };
});
