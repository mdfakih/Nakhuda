/**
 * Runs a tool from the project folder's true-case path. A Windows shell may start in "c:\site" while Node
 * resolves modules under "C:\Site"; Vitest then loads itself twice and stops with "reading 'config'".
 * Usage: node scripts/run.mjs <vitest|playwright> [arguments]
 */
import { spawn } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const PACKAGES = { vitest: 'vitest', playwright: '@playwright/test' };

const [tool = '', ...args] = process.argv.slice(2);
if (!Object.hasOwn(PACKAGES, tool)) {
  console.error(`Unknown tool "${tool}". Use one of: ${Object.keys(PACKAGES).join(', ')}`);
  process.exit(2);
}

const cwd = realpathSync.native(process.cwd()).replace(/^[a-z]:/, (drive) => drive.toUpperCase());
const manifest = createRequire(join(cwd, 'package.json')).resolve(`${PACKAGES[tool]}/package.json`);
const { bin } = JSON.parse(readFileSync(manifest, 'utf8'));
const entry = join(dirname(manifest), typeof bin === 'string' ? bin : bin[tool]);

const child = spawn(process.execPath, [entry, ...args], { cwd, stdio: 'inherit' });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
child.on('error', (error) => {
  console.error(error.message);
  process.exit(1);
});
child.on('exit', (code) => process.exit(code ?? 1));
