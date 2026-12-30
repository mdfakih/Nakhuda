/**
 * Makes the raster pictures of the classic site from vector sources: the seven stage sheets in its inks (AVIF, and PNG for
 * browsers from before 2021), the icons, and the picture for link previews. Run after classic:drawings and classic:fonts.
 * Usage: npm run classic:pictures [-- stage-3 share icons], everything by default
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { MADDER, PRINT, printIn } from './inks.mjs';

const OUT = 'classic/public';
const STAGES = [1, 2, 3, 4, 5, 6, 7];
const RATIO = 1448 / 1024;
/** classic/src/stage-list.ts and the pages name the same widths. */
const WIDTHS = [720, 1024, 1448];
const SHARE = { width: 1200, height: 630 };

const only = process.argv.slice(2);
const wanted = (name) => !only.length || only.includes(name);

const save = async (file, bytes) => {
  await writeFile(`${OUT}/${file}`, bytes);
  console.log(file, `${(bytes.length / 1024).toFixed(0)} KB`);
};
const dataUri = (type, bytes) => `data:${type};base64,${Buffer.from(bytes).toString('base64')}`;

/** Chrome draws the page, so that lines and letters look as they do on the site. */
async function shoot(browser, { width, height, body, clear = false }) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.setContent(`<body style="margin:0">${body}</body>`);
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((image) => image.decode()));
  });
  const picture = await page.screenshot({ omitBackground: clear });
  await page.close();
  return picture;
}

async function sheet(browser, stage) {
  const svg = printIn(PRINT, await readFile(`data/drawings/stage-${stage}.svg`, 'utf8'));
  for (const width of WIDTHS) {
    const height = Math.round(width / RATIO);
    const body = `<img style="display:block" width="${width}" height="${height}" src="${dataUri('image/svg+xml', svg)}">`;
    const picture = await shoot(browser, { width, height, body });
    await save(`drawings/stage-${stage}-${width}.avif`, await sharp(picture).avif({ quality: 50, effort: 6, chromaSubsampling: '4:4:4' }).toBuffer());
    if (width === WIDTHS[0]) await save(`drawings/stage-${stage}.png`, await sharp(picture).png({ palette: true, colours: 48, effort: 10, dither: 0 }).toBuffer());
  }
}

/** `fills`: the share of the height that the mark takes. */
async function icon(browser, mark, { file, size, fills, round }) {
  const tall = size * fills;
  const body = `<div style="width:${size}px;height:${size}px;background:${MADDER};border-radius:${round * size}px;display:grid;place-items:center"><img height="${tall}" src="${dataUri('image/svg+xml', mark)}"></div>`;
  await save(file, await shoot(browser, { width: size, height: size, body, clear: true }));
}

async function share(browser) {
  const [font, street] = await Promise.all([readFile(`${OUT}/fonts/besley.woff2`), readFile(`${OUT}/drawings/street.svg`)]);
  const body = `<style>@font-face{font-family:Besley;font-weight:400 700;src:url(${dataUri('font/woff2', font)})}</style>
    <div style="position:relative;width:1200px;height:630px;overflow:hidden;background:${MADDER};color:#fff;font-family:Besley">
      <p style="margin:0;padding:52px 60px 0;font-weight:600;font-size:124px;line-height:1.02;letter-spacing:-.02em">Nakhuda<br>and Associates</p>
      <p style="margin:0;padding:22px 64px 0;font-size:32px">Architects in Bhiwandi, Maharashtra</p>
      <img style="position:absolute;left:-170px;bottom:0;width:1540px" src="${dataUri('image/svg+xml', street)}">
    </div>`;
  await save('brand/share.jpg', await sharp(await shoot(browser, { ...SHARE, body })).jpeg({ quality: 82, mozjpeg: true }).toBuffer());
}

for (const folder of ['drawings', 'icons', 'brand']) await mkdir(`${OUT}/${folder}`, { recursive: true });
const mark = (await readFile('public/brand/mark.svg', 'utf8')).replace('currentColor', '#fff');
const browser = await chromium.launch({ channel: 'chrome' });
try {
  await Promise.all([
    ...STAGES.filter((stage) => wanted(`stage-${stage}`)).map((stage) => sheet(browser, stage)),
    ...(wanted('share') ? [share(browser)] : []),
    ...(wanted('icons') ? [
      { file: 'icons/icon-192.png', size: 192, fills: 0.76, round: 0.2 },
      { file: 'icons/icon-512.png', size: 512, fills: 0.76, round: 0.2 },
      { file: 'icons/maskable-512.png', size: 512, fills: 0.6, round: 0 },
      { file: 'icons/apple-touch-icon.png', size: 180, fills: 0.68, round: 0 },
    ] : []).map((options) => icon(browser, mark, options)),
  ]);
} finally {
  await browser.close();
}
