import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { earlyRequests } from './build/early.ts';
import { securityHeadersPlugin } from './build/security.ts';
import { sitePages } from './build/template.ts';

const root = import.meta.dirname;

export default defineConfig({
  root,
  appType: 'mpa',
  // PRACTICE_RECORD is for previews and tests only: see scripts/preview-complete.mjs.
  plugins: [sitePages(root, process.env.PRACTICE_RECORD), earlyRequests(), securityHeadersPlugin(root)],
  build: {
    target: 'es2022',
    // The styles reach further back than the scripts, because the page has to look right without them: see src/styles/older.css.
    cssTarget: ['chrome64', 'edge79', 'firefox60', 'safari12', 'ios12'],
    sourcemap: false,
    // The policy forbids inline code, so nothing may be inlined.
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
    rolldownOptions: {
      input: {
        index: resolve(root, 'index.html'),
        privacy: resolve(root, 'privacy/index.html'),
        legal: resolve(root, 'legal/index.html'),
        accessibility: resolve(root, 'accessibility/index.html'),
        '404': resolve(root, '404.html'),
      },
    },
  },
  worker: { format: 'es' },
  // A coverage run empties and refills this folder, and the file watcher then never rests: 160% of a processor core until closed.
  server: { watch: { ignored: ['**/coverage/**'] } },
  preview: { port: 4173, strictPort: true },
});
