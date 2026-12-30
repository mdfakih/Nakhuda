import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { securityHeadersPlugin } from '../build/security.ts';
import { sitePages } from '../build/template.ts';

const site = import.meta.dirname;
const project = resolve(site, '..');
const PAGES = ['', 'projects/', 'projects/suncity-orion/', 'projects/royal-enclave/', 'practice/', 'stages/', 'contact/', 'privacy/', 'legal/', 'accessibility/'];

/** The classic design: plain pages, no canvas. It shares the practice's facts, the contact form and the security headers with the moving one. */
export default defineConfig({
  root: site,
  appType: 'mpa',
  // Its own partials come first. What it does not have, such as the contact form, comes from the shared folder.
  plugins: [sitePages(project, process.env.PRACTICE_RECORD, ['classic/partials', 'partials']), securityHeadersPlugin(project)],
  build: {
    outDir: resolve(project, 'dist'),
    emptyOutDir: true,
    target: 'es2022',
    cssTarget: ['chrome64', 'edge79', 'firefox60', 'safari12', 'ios12'],
    sourcemap: false,
    // The policy forbids inline code, so nothing may be inlined.
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
    rolldownOptions: { input: [...PAGES.map((page) => resolve(site, page, 'index.html')), resolve(site, '404.html')] },
  },
  server: { fs: { allow: [project] }, watch: { ignored: ['**/coverage/**'] } },
  preview: { port: 4175, strictPort: true },
});
