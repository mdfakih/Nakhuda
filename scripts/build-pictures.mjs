/**
 * Makes the raster pictures from the vector sources:
 *   public/drawings/stage-N-WIDTH.avif  the seven sheets, for phones, tablets and computers. As SVG, several together crashed
 *                                       the GPU process of Chrome on Intel graphics, and browsers cannot decode SVG off the
 *                                       main thread.
 *   public/drawings/stage-N.png         the same for browsers from before 2021
 *   public/brand/town-*.avif, town.png  the town map behind the name when motion is off: upright, wide, and for old browsers
 *   public/brand/share.jpg              picture for link previews. WhatsApp leaves out pictures that are too heavy
 * Run after the map data or a drawing changes: npm run pictures
 */
import { readFile, stat, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { createServer } from 'vite';

const STAGES = 7;
const SHEET_RATIO = 1448 / 1024;
/** src/motion/drawings.ts and index.html name the same widths. */
const SHEET_WIDTHS = [720, 1024, 1448];
/** `pen`: how wide lines are drawn. A phone shows its picture at less than half size, so its lines have to be bolder. */
const TALL = { width: 860, height: 1480, spanKm: 4.6, centre: [0.4, -0.35], pen: 1.05 };
const WIDE = { width: 2000, height: 1250, spanKm: 11.6, centre: [0.4, -0.35], pen: 1 };
const SHARE = { width: 1200, height: 630, spanKm: 8.4, centre: [0.3, -0.1], pen: 0.6 };

/** Colour is kept at full detail: thin magenta and blue lines would otherwise turn grey. */
const avif = (quality) => (picture) => picture.avif({ quality, effort: 7, chromaSubsampling: '4:4:4' });
const png = (colours) => (picture) => picture.png({ palette: true, colours, effort: 10, dither: 0 });
const jpeg = (picture) => picture.jpeg({ quality: 80, mozjpeg: true });

/** Runs in the page: draws the town in plan with the site's own data and inks. */
async function drawTown({ width, height, spanKm, centre, pen, unitsPerMetre, title }) {
  const { readCity } = await import('/src/forms/city.ts');
  const { download } = await import('/src/lib/download.ts');
  const city = readCity(await download('/src/data/city.bin'), unitsPerMetre);
  const canvas = new OffscreenCanvas(width, height);
  const g = canvas.getContext('2d');
  const scale = width / spanKm;
  const X = (x) => (x - centre[0]) * scale + width / 2;
  const Y = (z) => (z - centre[1]) * scale + height / 2;
  g.fillStyle = '#f0d788';
  g.fillRect(0, 0, width, height);

  g.fillStyle = '#8cc6d6';
  g.beginPath();
  for (let i = 0; i < city.waterIndex.length; i += 3) {
    [0, 1, 2].forEach((k) => {
      const at = city.waterIndex[i + k] * 2;
      g[k ? 'lineTo' : 'moveTo'](X(city.water[at]), Y(city.water[at + 1]));
    });
    g.closePath();
  }
  g.fill();
  g.lineCap = 'round';
  g.strokeStyle = '#0b2a33';
  city.shoreDepth.forEach((depth, i) => {
    g.globalAlpha = depth ? 0.45 - depth * 0.07 : 0.95;
    g.lineWidth = (depth ? 0.8 : 1.3) * pen;
    g.beginPath();
    g.moveTo(X(city.shore[i * 4]), Y(city.shore[i * 4 + 1]));
    g.lineTo(X(city.shore[i * 4 + 2]), Y(city.shore[i * 4 + 3]));
    g.stroke();
  });
  const { a, b } = city.form;
  for (let i = 0; i < a.length; i += 4) {
    g.globalAlpha = b[i + 3];
    g.lineWidth = a[i + 3] * 1.25 * pen;
    g.beginPath();
    g.moveTo(X(a[i]), Y(a[i + 2]));
    g.lineTo(X(b[i]), Y(b[i + 2]));
    g.stroke();
  }
  g.globalAlpha = 1;
  if (title) {
    const face = new FontFace('Commissioner Flare', 'url(/fonts/commissioner-display.woff2)', { weight: '500 800' });
    self.document.fonts.add(await face.load());
    const write = (text, size, x, y, spacing) => {
      g.font = `700 ${size}px "Commissioner Flare"`;
      g.letterSpacing = `${spacing}px`;
      g.lineJoin = 'round';
      g.lineWidth = size * 0.11;
      g.strokeStyle = '#f0d788';
      g.strokeText(text, x, y);
      g.fillStyle = '#0b2a33';
      g.fillText(text, x, y);
    };
    write('Nakhuda', 262, 48, 372, -5);
    write('and Associates', 74, 62, 480, -1);
    write('Architects in Bhiwandi, Maharashtra', 38, 64, 556, 0);
    // The map's licence asks for credit wherever the map is shown, link previews included.
    write('© OpenStreetMap contributors', 17, 926, 604, 0);
  }
  const blob = await canvas.convertToBlob({ type: 'image/png' });
  return [...new Uint8Array(await blob.arrayBuffer())];
}

/** Runs in the page: one sheet. */
async function drawSheet({ svg, width, height }) {
  const image = new Image(width, height);
  image.src = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  await image.decode();
  const canvas = new OffscreenCanvas(width, height);
  const g = canvas.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, width, height);
  g.drawImage(image, 0, 0, width, height);
  const blob = await canvas.convertToBlob({ type: 'image/png' });
  return [...new Uint8Array(await blob.arrayBuffer())];
}

const server = await createServer({ server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
await server.listen();
const { port } = server.httpServer.address();
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${port}/robots.txt`);
  const { unitsPerMetre } = JSON.parse(await readFile('src/data/city-meta.json', 'utf8'));
  const save = async (file, bytes, encode) => {
    await writeFile(file, await encode(sharp(Uint8Array.from(bytes))).toBuffer());
    console.log(file, `${((await stat(file)).size / 1024).toFixed(0)} KB`);
  };
  for (let index = 1; index <= STAGES; index++) {
    const svg = await readFile(`data/drawings/stage-${index}.svg`, 'utf8');
    for (const width of SHEET_WIDTHS) {
      const sheet = await page.evaluate(drawSheet, { svg, width, height: Math.round(width / SHEET_RATIO) });
      await save(`public/drawings/stage-${index}-${width}.avif`, sheet, avif(50));
      if (width === SHEET_WIDTHS[0]) await save(`public/drawings/stage-${index}.png`, sheet, png(64));
    }
  }
  const tall = await page.evaluate(drawTown, { ...TALL, unitsPerMetre });
  await save('public/brand/town-tall.avif', tall, avif(42));
  await save('public/brand/town.png', tall, png(16));
  await save('public/brand/town-wide.avif', await page.evaluate(drawTown, { ...WIDE, unitsPerMetre }), avif(42));
  await save('public/brand/share.jpg', await page.evaluate(drawTown, { ...SHARE, unitsPerMetre, title: true }), jpeg);
} finally {
  await browser.close();
  await server.close();
}
