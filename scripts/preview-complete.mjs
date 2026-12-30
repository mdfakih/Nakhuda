/**
 * Builds the site from a complete, made-up record and serves it on port 4174, apart from the real build in dist/.
 * It shows the site as it will be once the practice has supplied its facts. The browser tests use it too.
 * Usage: node scripts/preview-complete.mjs
 */
import { build, preview } from 'vite';

process.env.PRACTICE_RECORD = 'tests/fixtures/practice-complete.json';
const outDir = 'node_modules/.cache/complete-site';

await build({ logLevel: 'warn', build: { outDir, emptyOutDir: true } });
const server = await preview({ build: { outDir }, preview: { port: 4174, strictPort: true } });
server.printUrls();
