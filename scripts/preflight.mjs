/**
 * Release gate. Lists every client fact that is missing or malformed, every project the practice has not
 * confirmed, copy it has not approved, and a site that is still at the preview stage. Exits 1 while anything is open.
 * Usage: node scripts/preflight.mjs [path to practice.json]
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const RECORD = 'src/content/practice.json';

/** Country code and number: 11 to 15 digits, with spaces or hyphens between them. src/lib/brief.ts holds the same rule. */
const PHONE = /^\+[1-9](?:[\s-]?\d){10,14}$/;

/** `optional` facts may be set to false, which means "we choose not to publish this". */
const FACTS = [
  { key: 'coaNumber', pattern: /^CA\/(\d{2}|\d{4})\/\d{1,6}$/, need: 'Council of Architecture registration number, like CA/2001/12345. Only a registered architect may use the title (Architects Act 1972, s.37).' },
  { key: 'phone', pattern: PHONE, need: 'Phone number with country code, like +91 98765 43210.' },
  { key: 'whatsapp', pattern: PHONE, optional: true, need: 'WhatsApp number with country code, or false if the practice does not use it.' },
  // The address goes into mailto links, so nothing that could add a second recipient. src/lib/brief.ts holds the same rule.
  { key: 'email', pattern: /^[^\s@?&,;:%<>"]+@[^\s@?&,;:%<>"]+\.[^\s@?&,;:%<>"]+$/, need: 'Email address. The contact form, the privacy page and security.txt all use it.' },
  { key: 'address', need: 'Office address as the practice wants it published.' },
  { key: 'postcode', pattern: /^\d{6}$/, need: 'Six-digit PIN code of the office.' },
  { key: 'hours', optional: true, need: 'Office hours, or false to leave them out.' },
  { key: 'siteUrl', pattern: /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}$/, need: 'Final web address with https, no path and no slash at the end, like https://example.in.' },
  { key: 'grievanceContact', need: 'Name of the person who answers privacy questions (DPDP Act 2023, s.8).' },
];

export const isBlank = (value) => value === null || value === undefined || value === '' || (typeof value === 'string' && !value.trim());

export function findGaps(practice) {
  const facts = FACTS.flatMap(({ key, pattern, optional, need }) => {
    const value = practice[key];
    if (optional && value === false) return [];
    if (isBlank(value) || typeof value !== 'string') return [{ key, need }];
    const sound = value === value.trim() && (!pattern || pattern.test(value));
    return !sound ? [{ key, need: `"${value}" does not look right. ${need}`, wrong: true }] : [];
  });
  const projects = (practice.projects ?? [])
    .filter((project) => project.confirmedByPractice !== true)
    .map((project) => ({ key: `project ${project.id}`, need: `Practice to confirm its role. Evidence so far: ${project.evidence}.` }));
  const copy = practice.copyApprovedByPractice === true ? [] : [{ key: 'copyApprovedByPractice', need: 'Practice to read and approve every page.' }];
  const stage = practice.stage === 'live' ? [] : [{ key: 'stage', need: 'Change it to "live" last, when all else is settled. Until then hosts build a preview: see scripts/build-host.mjs.' }];
  return [...facts, ...projects, ...copy, ...stage];
}

export function main(file = RECORD) {
  const gaps = findGaps(JSON.parse(readFileSync(file, 'utf8')));
  if (!gaps.length) {
    console.log('Ready to publish: every fact is present, and the practice has confirmed projects and copy.');
    return 0;
  }
  const width = Math.max(...gaps.map((gap) => gap.key.length)) + 2;
  console.error(`Not ready to publish. ${gaps.length} open in ${file}:\n`);
  for (const { key, need } of gaps) console.error(`  ${key.padEnd(width)}${need}`);
  return 1;
}

/** True when Node was started with this script, and not when a test imports it. Case is ignored: a Windows shell may say d:\ where Node says D:\. */
export function isRunAs(url) {
  const started = process.argv[1];
  return Boolean(started) && resolve(started).toLowerCase() === resolve(fileURLToPath(url)).toLowerCase();
}

if (isRunAs(import.meta.url)) process.exitCode = main(process.argv[2]);
