import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { findGaps, main } from '../../scripts/preflight.mjs';

const complete = {
  name: 'Example Practice', principal: 'A. Person', locality: 'Bhiwandi', region: 'Maharashtra', country: 'IN',
  coaNumber: 'CA/2001/12345', phone: '+91 98765 43210', whatsapp: '+919876543210', email: 'hello@example.in',
  address: '1 Example Road', postcode: '421302', hours: 'Mon to Sat, 10 to 6', siteUrl: 'https://example.in',
  grievanceContact: 'A. Person',
  projects: [{ id: 'one', confirmedByPractice: true, evidence: 'register entry' }],
  copyApprovedByPractice: true,
  stage: 'live',
};
const labels = (practice: unknown) => findGaps(practice).map((gap: { key: string }) => gap.key);

describe('findGaps', () => {
  it('finds nothing in a complete record', () => {
    expect(findGaps(complete)).toEqual([]);
  });

  it.each(['coaNumber', 'phone', 'whatsapp', 'email', 'address', 'postcode', 'hours', 'siteUrl', 'grievanceContact'])('reports a missing %s', (key) => {
    expect(labels({ ...complete, [key]: null })).toEqual([key]);
    expect(labels({ ...complete, [key]: '  ' })).toEqual([key]);
  });

  it('accepts false as a decision not to publish, but only where the law leaves a choice', () => {
    expect(labels({ ...complete, whatsapp: false, hours: false })).toEqual([]);
    expect(labels({ ...complete, coaNumber: false, email: false })).toEqual(['coaNumber', 'email']);
  });

  it.each([
    ['coaNumber', '12345'], ['email', 'hello(at)example.in'], ['email', 'a@example.in?bcc=x%40example.org'], ['email', 'a@example.in,b@example.in'], ['siteUrl', 'http://example.in'], ['siteUrl', 'https://example.in/home'], ['siteUrl', 'https://example.in/'],
    ['whatsapp', '98765'], ['whatsapp', '+9876543210'], ['phone', '+9876543210'], ['phone', 'call me'], ['phone', ' +91 98765 43210'], ['siteUrl', 'https://example.in '], ['postcode', '42130'],
  ])('reports a %s that looks wrong: %s', (key, value) => {
    expect(labels({ ...complete, [key]: value })).toEqual([key]);
  });

  it('reports each unconfirmed project with its evidence, and unapproved copy', () => {
    const gaps = findGaps({ ...complete, projects: [{ id: 'two', confirmedByPractice: false, evidence: 'firm name only' }], copyApprovedByPractice: false });
    expect(gaps.map((g: { key: string }) => g.key)).toEqual(['project two', 'copyApprovedByPractice']);
    expect(gaps[0]?.need).toContain('firm name only');
  });
});

describe('the stage of the site', () => {
  it('is the last thing to change: a preview is never ready to publish', () => {
    for (const stage of ['preview', 'Live', undefined]) expect(labels({ ...complete, stage })).toEqual(['stage']);
  });
});

describe('npm run preflight', () => {
  const folder = mkdtempSync(join(tmpdir(), 'preflight-'));
  afterAll(() => rmSync(folder, { recursive: true, force: true }));
  const run = (practice: unknown) => {
    const file = join(folder, 'practice.json');
    writeFileSync(file, JSON.stringify(practice));
    try {
      return { status: 0, text: execFileSync(process.execPath, ['scripts/preflight.mjs', file], { encoding: 'utf8', stdio: 'pipe' }) };
    } catch (error) {
      const failure = error as { status: number; stdout: string; stderr: string };
      return { status: failure.status, text: failure.stdout + failure.stderr };
    }
  };

  it('passes a complete record', () => {
    expect(run(complete)).toMatchObject({ status: 0 });
  });

  it('fails and lists every gap otherwise', () => {
    const { status, text } = run({ ...complete, coaNumber: null, email: null });
    expect(status).toBe(1);
    expect(text).toContain('coaNumber');
    expect(text).toContain('email');
  });

  it('gives each gap its own line, and a single line when nothing is open', () => {
    const lines: string[] = [];
    const listen = (line: string) => void lines.push(line);
    const spies = [vi.spyOn(console, 'error').mockImplementation(listen), vi.spyOn(console, 'log').mockImplementation(listen)];
    const file = join(folder, 'practice.json');
    writeFileSync(file, JSON.stringify({ ...complete, phone: null, address: null }));
    expect(main(file)).toBe(1);
    expect(lines).toHaveLength(3);
    writeFileSync(file, JSON.stringify(complete));
    expect(main(file)).toBe(0);
    expect(lines).toHaveLength(4);
    spies.forEach((spy) => spy.mockRestore());
  });

  it('can read the real record', () => {
    expect(Array.isArray(findGaps(JSON.parse(readFileSync('src/content/practice.json', 'utf8'))))).toBe(true);
  });
});
