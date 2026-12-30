import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { STEPS, main, stepsFor, toPreview } from '../../scripts/build-host.mjs';
import { findGaps } from '../../scripts/preflight.mjs';

vi.mock('node:child_process', async (original) => ({ ...(await original<typeof import('node:child_process')>()), spawnSync: vi.fn(() => ({ status: 7 })) }));

const open = {
  name: 'Example Practice', principal: 'A. Person', locality: 'Bhiwandi', region: 'Maharashtra', country: 'IN',
  coaNumber: null, phone: null, whatsapp: null, email: null, address: null, postcode: null, hours: null, siteUrl: null, grievanceContact: null,
  projects: [{ id: 'one', confirmedByPractice: false, evidence: 'register entry' }],
  copyApprovedByPractice: false,
  stage: 'preview',
};
const FACTS = ['coaNumber', 'phone', 'whatsapp', 'email', 'address', 'postcode', 'hours', 'grievanceContact'] as const;

describe('toPreview', () => {
  it('fills every open fact, so the practice sees the whole site', () => {
    const preview = toPreview(open);
    for (const key of FACTS) expect(preview[key], key).toEqual(expect.stringMatching(/\S/));
    expect(preview.preview).toBe(true);
  });

  it('uses samples that nobody can take for real, and that reach nobody', () => {
    const { phone, whatsapp, email, coaNumber, address, postcode, hours, grievanceContact } = toPreview(open);
    // No Indian number starts with a zero after the country code, and example.com takes no mail.
    for (const number of [phone, whatsapp]) expect(number).toMatch(/^\+91[ 0]+$/);
    expect(email).toMatch(/@example\.com$/);
    expect(postcode).toBe('000000');
    for (const text of [coaNumber, address, hours, grievanceContact]) expect(text).toMatch(/sample/i);
  });

  it('keeps every fact that is known, and every decision not to publish one', () => {
    const preview = toPreview({ ...open, phone: '+91 98765 43210', hours: false });
    expect(preview.phone).toBe('+91 98765 43210');
    expect(preview.hours).toBe(false);
    expect(preview.email).toMatch(/example\.com$/);
  });

  it('names the samples it used, so no real fact is called one', () => {
    expect(toPreview(open).samples).toBe('registration number, phone, WhatsApp, email, address, PIN code, hours, contact for privacy');
    expect(toPreview({ ...open, phone: '+91 98765 43210', coaNumber: 'CA/2001/12345' }).samples).toBe('WhatsApp, email, address, PIN code, hours, contact for privacy');
    const known = { coaNumber: 'CA/2001/12345', phone: '+91 98765 43210', whatsapp: false, email: 'hello@example.in', address: '1 Example Road', postcode: '421302', hours: false, grievanceContact: 'A. Person' };
    expect(toPreview({ ...open, ...known }).samples).toBeNull();
  });

  it('stops at a fact that looks wrong, and does not hide it behind a sample', () => {
    expect(() => toPreview({ ...open, phone: '98765 43210' })).toThrow(/phone.*98765 43210/s);
    expect(() => toPreview({ ...open, email: 'hello@example.in ' })).toThrow(/email/);
  });

  it('approves nothing on behalf of the practice, so a preview never counts as ready', () => {
    const preview = toPreview(open);
    expect(preview.projects).toEqual(open.projects);
    expect(preview.copyApprovedByPractice).toBe(false);
    expect(findGaps(preview).length).toBeGreaterThan(0);
  });

  it('takes the web address from the host, for the picture that messengers show with a link', () => {
    expect(toPreview(open, 'nakhuda.vercel.app').siteUrl).toBe('https://nakhuda.vercel.app');
    expect(toPreview({ ...open, siteUrl: 'https://example.in' }, 'nakhuda.vercel.app').siteUrl).toBe('https://nakhuda.vercel.app');
    // Without the host's own address there is no picture: the final address may not lead anywhere yet.
    expect(toPreview({ ...open, siteUrl: 'https://example.in' }).siteUrl).toBeNull();
    for (const odd of [undefined, '', 'localhost', 'a.app/"><script>', 'https://a.app']) expect(toPreview(open, odd).siteUrl, String(odd)).toBeNull();
  });

  it('leaves the record it was given alone', () => {
    const before = structuredClone(open);
    toPreview(open, 'nakhuda.vercel.app');
    expect(open).toEqual(before);
  });
});

describe('npm run build:host', () => {
  const steps = () => ({ preview: vi.fn(async () => 0), release: vi.fn(async () => 7) });

  it('builds a preview until the practice has approved the site', async () => {
    const run = steps();
    expect(await main(open, run, { VERCEL_PROJECT_PRODUCTION_URL: 'nakhuda.vercel.app' })).toBe(0);
    expect(run.preview).toHaveBeenCalledWith(toPreview(open, 'nakhuda.vercel.app'));
    expect(run.release).not.toHaveBeenCalled();
  });

  it('runs the release gate once the site is live, and hands on its verdict', async () => {
    const run = steps();
    expect(await main({ ...open, stage: 'live' }, run, {})).toBe(7);
    expect(run.preview).not.toHaveBeenCalled();
  });

  it('stops at any other stage: a slip of the pen must not turn a live site back into a preview', async () => {
    for (const stage of ['Live', '', null, undefined]) {
      const run = steps();
      await expect(main({ ...open, stage }, run, {})).rejects.toThrow(/stage/);
      expect(run.preview).not.toHaveBeenCalled();
      expect(run.release).not.toHaveBeenCalled();
    }
  });
});

describe('the release step', () => {
  it('runs the gate on the real record, whatever record the surroundings name', async () => {
    vi.stubEnv('PRACTICE_RECORD', 'tests/fixtures/practice-complete.json');
    expect(await STEPS.release()).toBe(7);
    const [command, options] = vi.mocked(spawnSync).mock.calls[0] as unknown as [string, { env: NodeJS.ProcessEnv }];
    expect(command).toBe('npm run release');
    expect(options.env.PRACTICE_RECORD).toBeUndefined();
    expect(options.env.PATH ?? options.env.Path).toBeTruthy();
    vi.unstubAllEnvs();
  });

  it('fails when the command cannot be started, and the gate comes first in it', async () => {
    vi.mocked(spawnSync).mockReturnValueOnce({ status: null } as ReturnType<typeof spawnSync>);
    expect(await STEPS.release()).toBe(1);
    const { scripts } = JSON.parse(readFileSync('package.json', 'utf8')) as { scripts: Record<string, string> };
    expect(scripts.release).toBe('npm run preflight && npm run check && npm run build');
    expect(scripts['build:host']).toBe('node scripts/build-host.mjs classic');
  });
});

describe('the choice of design', () => {
  it('releases each design with its own command, behind the same gate', async () => {
    vi.mocked(spawnSync).mockClear();
    await stepsFor('classic').release();
    await stepsFor().release();
    expect(vi.mocked(spawnSync).mock.calls.map(([command]) => command)).toEqual(['npm run release:classic', 'npm run release']);
    const { scripts } = JSON.parse(readFileSync('package.json', 'utf8')) as { scripts: Record<string, string> };
    expect(scripts['release:classic']).toBe('npm run preflight && npm run check && npm run classic:build');
  });

  it('stops at a design it does not know', () => {
    for (const name of ['modern', 'toString']) expect(() => stepsFor(name)).toThrow(/moving, classic/);
  });
});

describe('the classic design, built as a host builds it', () => {
  const outDir = mkdtempSync(join(tmpdir(), 'classic-'));
  const read = (file: string) => readFileSync(join(outDir, file), 'utf8');

  beforeAll(async () => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    await stepsFor('classic').preview(toPreview(open, 'classic.vercel.app'), { logLevel: 'silent', build: { outDir, emptyOutDir: true } });
  });
  afterAll(() => {
    vi.restoreAllMocks();
    delete process.env.PRACTICE_RECORD;
    rmSync(outDir, { recursive: true, force: true });
  });

  it('names the samples on every page, keeps them from machines and stays out of search', () => {
    for (const file of ['index.html', 'projects/index.html', 'projects/suncity-orion/index.html', 'practice/index.html', 'stages/index.html', 'contact/index.html', 'legal/index.html', '404.html']) {
      expect(read(file), file).toContain('These details are samples: registration number, phone');
      expect(read(file), file).toContain('content="noindex"');
      expect(read(file), file).not.toMatch(/ld\+json|preview/i);
    }
    expect(read('index.html')).toContain('content="https://classic.vercel.app/brand/share.jpg"');
    expect(existsSync(join(outDir, 'sitemap.xml'))).toBe(false);
  });

  it('ships nothing of the map, whose licence asks for a credit that this design does not carry', () => {
    expect(existsSync(join(outDir, 'brand/town.png'))).toBe(false);
    expect(read('index.html')).not.toContain('OpenStreetMap');
  });
});

describe('the preview step, with the real pages', () => {
  const outDir = mkdtempSync(join(tmpdir(), 'preview-'));
  const read = (file: string) => readFileSync(join(outDir, file), 'utf8');
  const PAGES = ['index.html', 'privacy/index.html', 'legal/index.html', 'accessibility/index.html', '404.html'];
  const build = (record: object) => STEPS.preview(toPreview(record, 'nakhuda.vercel.app'), { logLevel: 'silent', build: { outDir, emptyOutDir: true } });

  beforeAll(async () => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    expect(await build(open)).toBe(0);
  });
  afterAll(() => {
    vi.restoreAllMocks();
    delete process.env.PRACTICE_RECORD;
    rmSync(outDir, { recursive: true, force: true });
  });

  it('names the samples on every page, and nowhere calls itself a preview', () => {
    for (const file of PAGES) {
      expect(read(file), file).toContain('These details are samples: registration number, phone');
      expect(read(file), file).not.toMatch(/preview/i);
      expect(read(file), file).toContain('content="noindex"');
    }
  });

  it('shows the samples to people and keeps them from machines', () => {
    const home = read('index.html');
    for (const text of ['+91 00000 00000', 'sample@example.com', 'Sample address', 'CA/0000/00000 (sample)', 'Not all of these details are real yet']) expect(home).toContain(text);
    expect(home).toContain('content="https://nakhuda.vercel.app/brand/share.jpg"');
    expect(home).not.toContain('ld+json');
    for (const file of ['sitemap.xml', '.well-known/security.txt']) expect(existsSync(join(outDir, file)), file).toBe(false);
  });

  it('calls nothing a sample once every fact is there', async () => {
    const known = { coaNumber: 'CA/2001/12345', phone: '+91 98765 43210', whatsapp: false, email: 'hello@example.in', address: '1 Example Road', postcode: '421302', hours: false, grievanceContact: 'A. Person' };
    await build({ ...open, ...known });
    expect(read('index.html')).toContain('CA/2001/12345');
    for (const file of PAGES) expect(read(file), file).not.toMatch(/samples?\b/i);
  });
});
