import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// On GitHub Pages a project site lives under /<repo-name>/.
// The deploy workflow sets VITE_BASE automatically.
export default defineConfig({
  base: process.env.VITE_BASE || '/',
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        resolver: resolve(import.meta.dirname, 'r/index.html'),
      },
    },
  },
});
