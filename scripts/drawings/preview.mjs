/**
 * Renders drawings to PNG for review.
 * node scripts/drawings/preview.mjs outDir name[@x,y,w,h] ...   one sheet, or a zoomed part of it
 * node scripts/drawings/preview.mjs outDir contact              cards on white and buff, and the brand files
 */
import { existsSync, readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const CARDS = ['rain', 'sun', 'looms', 'creek', 'lanes', 'light', 'damp', 'rules'];
const [out, ...jobs] = process.argv.slice(2);
const inline = (file) => `data:image/${file.endsWith('png') ? 'png' : 'svg+xml'};base64,${readFileSync(file).toString('base64')}`;
const shown = (page) => page.waitForFunction(() => [...document.images].every((image) => image.complete && image.naturalWidth));

async function contact(browser) {
  const cards = (paper) => CARDS.map((name) => `<img width="480" height="300" style="background:${paper};padding:12px" src="${inline(`public/drawings/condition-${name}.svg`)}">`).join('');
  for (const [name, paper] of [['white', '#fff'], ['buff', '#F0D788']]) {
    const page = await browser.newPage({ viewport: { width: 1536, height: 990 } });
    await page.setContent(`<body style="margin:0;background:#889;display:grid;grid-template-columns:repeat(3,504px);gap:6px">${cards(paper)}</body>`);
    await shown(page);
    await page.screenshot({ path: `${out}/cards-${name}.png` });
  }
  const files = ['public/brand/mark.svg', 'public/favicon.svg', 'public/icons/icon-512.png', 'public/icons/maskable-512.png', 'public/icons/apple-touch-icon.png'].filter(existsSync);
  const page = await browser.newPage({ viewport: { width: 1500, height: 420 } });
  const small = ['public/favicon.svg', 'public/brand/mark.svg'].map((file) => `<div>${[16, 24, 32, 40, 48].map((size) => `<img height="${size}" style="margin:8px" src="${inline(file)}">`).join('')}</div>`).join('');
  await page.setContent(`<body style="margin:0;background:#fff;display:flex;gap:16px;align-items:center;padding:20px">${files.map((file) => `<img height="250" src="${inline(file)}">`).join('')}<div>${small}</div></body>`);
  await shown(page);
  await page.screenshot({ path: `${out}/brand.png` });
}

async function sheet(browser, job, i) {
  const [name, crop] = job.split('@');
  const svg = readFileSync(`${name.startsWith('stage-') ? 'data' : 'public'}/drawings/${name}.svg`, 'utf8');
  const [, w, h] = svg.match(/viewBox="0 0 (\d+) (\d+)"/).map(Number);
  const [x, y, cw, ch] = crop ? crop.split(',').map(Number) : [0, 0, w, h];
  const zoom = Math.min(1600 / cw, 1130 / ch, crop ? 6 : 1.1);
  const page = await browser.newPage({ viewport: { width: Math.round(cw * zoom), height: Math.round(ch * zoom) } });
  await page.setContent(`<body style="margin:0;background:#F0D788;overflow:hidden"><img src="${inline(`${name.startsWith('stage-') ? 'data' : 'public'}/drawings/${name}.svg`)}" style="position:absolute;width:${w * zoom}px;left:${-x * zoom}px;top:${-y * zoom}px">`);
  await shown(page);
  await page.screenshot({ path: `${out}/${name}${crop ? `-zoom${i}` : ''}.png` });
}

const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  await Promise.all(jobs.map((job, i) => (job === 'contact' ? contact(browser) : sheet(browser, job, i))));
} finally {
  await browser.close();
}
