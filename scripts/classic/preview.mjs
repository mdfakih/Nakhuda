/**
 * Builds the classic site as a host does while the practice has not approved it, with samples for open facts, and serves
 * it on port 4175, apart from the real build in dist/. The browser tests use it. Usage: node scripts/classic/preview.mjs
 */
import { readFileSync } from 'node:fs';
import { preview } from 'vite';
import { stepsFor, toPreview } from '../build-host.mjs';

const configFile = 'classic/vite.config.ts';
const outDir = `${process.cwd()}/node_modules/.cache/classic-site`;

await stepsFor('classic').preview(toPreview(JSON.parse(readFileSync('src/content/practice.json', 'utf8'))), { logLevel: 'warn', build: { outDir, emptyOutDir: true } });
const server = await preview({ configFile, build: { outDir }, preview: { port: 4175, strictPort: true } });
server.printUrls();
