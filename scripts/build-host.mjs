/**
 * What Vercel and Netlify run: see build/security.ts and netlify.toml.
 * While "stage" in practice.json is "preview", this builds the site for the practice to look at. Facts that are still open
 * get samples, every page names them, and search engines are asked to stay away. No page says that it is a preview.
 * At "live" it runs the release gate instead, which knows no samples and fails when a fact is missing.
 * Usage: node scripts/build-host.mjs [moving | classic]. Which of the two designs a branch publishes is set in package.json.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { build } from 'vite';
import { findGaps, isBlank, isRunAs } from './preflight.mjs';

const RECORD = 'src/content/practice.json';
/** One for each process: two builds at the same time would otherwise print each other's facts. */
const PREVIEW_RECORD = `node_modules/.cache/preview-record-${process.pid}.json`;

/** Nobody can take these for real, and they reach nobody: no Indian number starts with a zero, and example.com takes no mail. */
const SAMPLES = [
  { key: 'coaNumber', name: 'registration number', value: 'CA/0000/00000 (sample)' },
  { key: 'phone', name: 'phone', value: '+91 00000 00000' },
  { key: 'whatsapp', name: 'WhatsApp', value: '+91 00000 00000' },
  { key: 'email', name: 'email', value: 'sample@example.com' },
  { key: 'address', name: 'address', value: 'Sample address' },
  { key: 'postcode', name: 'PIN code', value: '000000' },
  { key: 'hours', name: 'hours', value: '10 am to 6 pm (sample)' },
  { key: 'grievanceContact', name: 'contact for privacy', value: 'Sample Name' },
];

/** `host`: the domain the preview is served from, without https. Messengers need it to show a picture with a link. */
export function toPreview(practice, host) {
  const wrong = findGaps(practice).filter((gap) => gap.wrong);
  if (wrong.length) throw new Error(`Please correct ${RECORD}:\n${wrong.map(({ key, need }) => `  ${key}: ${need}`).join('\n')}`);
  const used = SAMPLES.filter(({ key }) => isBlank(practice[key]));
  return {
    ...practice,
    ...Object.fromEntries(used.map(({ key, value }) => [key, value])),
    siteUrl: /^[a-z0-9.-]+\.[a-z]{2,}$/.test(host ?? '') ? `https://${host}` : null,
    preview: true,
    samples: used.map(({ name }) => name).join(', ') || null,
  };
}

export const STEPS = {
  /** `options` go to Vite. The tests build into a folder of their own. */
  async preview(record, options = {}) {
    mkdirSync(dirname(PREVIEW_RECORD), { recursive: true });
    writeFileSync(PREVIEW_RECORD, JSON.stringify(record));
    process.env.PRACTICE_RECORD = PREVIEW_RECORD;
    console.log(`Preview build. Samples: ${record.samples ?? 'none'}. Once the practice has approved the site, set "stage" to "live" in ${RECORD}.`);
    try {
      await build(options);
    } finally {
      rmSync(PREVIEW_RECORD, { force: true });
    }
    return 0;
  },
  async release(script = 'release') {
    // The gate checks the real record. One that the surroundings name would get past it and into the pages.
    const env = { ...process.env, PRACTICE_RECORD: undefined };
    return spawnSync(`npm run ${script}`, { stdio: 'inherit', shell: true, env }).status ?? 1;
  },
};

/** The two designs of the site, by name. */
const DESIGNS = {
  moving: { configFile: 'vite.config.ts', release: 'release' },
  classic: { configFile: 'classic/vite.config.ts', release: 'release:classic' },
};

export function stepsFor(design = 'moving') {
  if (!Object.hasOwn(DESIGNS, design)) throw new Error(`Unknown design "${design}". Use one of: ${Object.keys(DESIGNS).join(', ')}`);
  const { configFile, release } = DESIGNS[design];
  return {
    preview: (record, options = {}) => STEPS.preview(record, { configFile, ...options }),
    release: () => STEPS.release(release),
  };
}

/** Gives the exit code. Any other stage is a mistake and stops the build: guessing could turn a live site back into a preview. */
export async function main(practice, steps = STEPS, env = process.env) {
  if (practice.stage === 'preview') return steps.preview(toPreview(practice, env.VERCEL_PROJECT_PRODUCTION_URL));
  if (practice.stage === 'live') return steps.release();
  throw new Error(`"stage" in ${RECORD} has to be "preview" or "live", not ${JSON.stringify(practice.stage)}`);
}

if (isRunAs(import.meta.url)) process.exitCode = await main(JSON.parse(readFileSync(RECORD, 'utf8')), stepsFor(process.argv[2]));
