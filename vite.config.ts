/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',
  experimental: {
    // Images and other files referenced from JS become document-relative strings
    // ("./assets/x.webp"), identical in the client build and the SSR prerender, so hydrated image
    // URLs match the prerendered markup; index.html always sits next to assets/, so this works from
    // any folder. Scripts (the solver worker) keep the default: Vite resolves those against
    // import.meta.url, the chunk's own location. CSS keeps its default too.
    renderBuiltUrl(filename, { hostType }) {
      return hostType === 'js' && !filename.endsWith('.js') ? `./${filename}` : { relative: true };
    },
  },
  build: {
    target: 'es2022',
    sourcemap: true,
  },
  worker: {
    format: 'es',
  },
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.{ts,tsx}'],
    setupFiles: ['tests/setup.ts'],
    restoreMocks: true,
  },
});
