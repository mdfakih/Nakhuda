/**
 * Brand mark: a pointed arch standing on the waterline, and its reflection, which is also a hull.
 * The arch is two-centred. Half width h, centres 0.6 h either side of the axis, radius 1.6 h, apex 1.483 h.
 */
import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { BUFF, INK } from './lib/sheet.mjs';

const f = (v) => String(Math.round(v * 100) / 100);
const CENTRE = 0.6;
const RADIUS = 1.6;
const APEX = Math.sqrt(RADIUS ** 2 - CENTRE ** 2);

/** Half width at a distance y from the springing line. */
const half = (h, y) => Math.max(0, Math.sqrt((RADIUS * h) ** 2 - y * y) - CENTRE * h);

/** Doorway above the line y = base: two arcs outside, two inside, one thickness all round. */
function arch(x, base, h, thickness) {
  const r = RADIUS * h;
  const outer = `M${f(x - h)} ${f(base)}A${f(r)} ${f(r)} 0 0 1 ${f(x)} ${f(base - APEX * h)}A${f(r)} ${f(r)} 0 0 1 ${f(x + h)} ${f(base)}`;
  const inner = r - thickness;
  const rise = Math.sqrt(inner ** 2 - (CENTRE * h) ** 2);
  return `${outer}H${f(x + h - thickness)}A${f(inner)} ${f(inner)} 0 0 0 ${f(x)} ${f(base - rise)}A${f(inner)} ${f(inner)} 0 0 0 ${f(x - h + thickness)} ${f(base)}Z`;
}

/** One band of the reflection, from depth a to depth b below the line y = base. */
function band(x, base, h, a, b) {
  const r = f(RADIUS * h);
  const [wa, wb] = [half(h, a), half(h, b)];
  const foot = wb > 0.05 ? `H${f(x + wb)}` : '';
  return `M${f(x - wa)} ${f(base + a)}A${r} ${r} 0 0 0 ${f(x - wb)} ${f(base + b)}${foot}A${r} ${r} 0 0 0 ${f(x + wa)} ${f(base + a)}Z`;
}

/** Full mark in a box 2 h wide. Bands thin out and gaps open with depth, as reflections do. */
const BANDS = [[0, 0.36], [0.43, 0.61], [0.7, 0.83], [0.92, 1]];
function mark(x, waterline, h, gap) {
  const deep = APEX * h;
  return arch(x, waterline - gap / 2, h, h * 0.36) + BANDS.map(([a, b]) => band(x, waterline + gap / 2, h, a * deep, b * deep)).join('');
}

const svg = (box, title, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}"><title>${title}</title>${body}</svg>\n`;

/** Square icon. inset is the share of the height that the mark fills. */
function icon(fills, round) {
  const h = (100 * fills - 5) / (2 * APEX);
  return svg('0 0 100 100', 'Nakhuda and Associates', `<rect width="100" height="100" rx="${round}" fill="${BUFF}"/><path fill="${INK}" d="${mark(50, 50, h, 5)}"/>`);
}

/** Browser tab: a heavier doorway and two bands. Edges sit on sixteenths, so 16 px stays crisp. */
function tab() {
  const h = 20;
  const body = arch(32, 36, h, 8) + band(32, 40, h, 0, 8) + band(32, 40, h, 12, 18);
  return svg('0 0 64 64', 'Nakhuda and Associates', `<rect width="64" height="64" rx="12" fill="${BUFF}"/><path fill="${INK}" d="${body}"/>`);
}

export async function build() {
  mkdirSync('public/brand', { recursive: true });
  mkdirSync('public/icons', { recursive: true });
  const h = 32;
  writeFileSync('public/brand/mark.svg', svg('0 0 64 100', 'Nakhuda and Associates', `<path fill="currentColor" d="${mark(32, 50, h, 100 - 2 * APEX * h)}"/>`));
  writeFileSync('public/favicon.svg', tab());

  const icons = [
    ['public/icons/icon-192.png', 192, icon(0.8, 20)],
    ['public/icons/icon-512.png', 512, icon(0.8, 20)],
    ['public/icons/maskable-512.png', 512, icon(0.62, 0)],
    ['public/icons/apple-touch-icon.png', 180, icon(0.7, 0)],
  ];
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    await Promise.all(icons.map(async ([file, size, source]) => {
      const page = await browser.newPage({ viewport: { width: size, height: size } });
      await page.setContent(`<body style="margin:0"><img width="${size}" height="${size}" style="display:block" src="data:image/svg+xml;base64,${Buffer.from(source).toString('base64')}"></body>`);
      await page.waitForFunction(() => document.images[0].complete);
      await page.screenshot({ path: file, omitBackground: true });
    }));
  } finally {
    await browser.close();
  }
  return ['public/brand/mark.svg', 'public/favicon.svg', ...icons.map(([file]) => file)].map((file) => `${file} ${(statSync(file).size / 1024).toFixed(1)} KB`);
}
