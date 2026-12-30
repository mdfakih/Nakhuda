/** Draws every sheet, condition diagram and brand file. Usage: node scripts/drawings/build.mjs [name ...] */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { Board, SHEET, WHITE } from './lib/sheet.mjs';
import { loadType } from './lib/type.mjs';

const TITLES = {
  1: 'Concept sketch of a narrow courtyard building between two neighbours',
  2: 'Typical floor plan with a central court and dog-leg stair',
  3: 'Site plan for approval with plot margins and an area table',
  4: 'Wall section at a window with slab, lintel and chajja',
  5: 'Three contractor offers compared trade by trade',
  6: 'Long section of the building half built',
  7: 'Street elevation of the finished building',
};
const only = process.argv.slice(2);
const wanted = (name) => !only.length || only.includes(name);
const type = await loadType();
mkdirSync('public/drawings', { recursive: true });
mkdirSync('data/drawings', { recursive: true });
const report = [];
const save = (file, content) => {
  writeFileSync(file, content);
  report.push(`${file} ${(Buffer.byteLength(content) / 1024).toFixed(1)} KB`);
};

for (const number of [1, 2, 3, 4, 5, 6, 7]) {
  const file = new URL(`./sheets/stage-${number}.mjs`, import.meta.url);
  if (!wanted(`stage-${number}`) || !existsSync(file)) continue;
  const board = new Board(type);
  (await import(file.href)).draw(board);
  // Source files, not published: several of these on one page can crash the GPU process of Chrome. See build-pictures.mjs.
  save(`data/drawings/stage-${number}.svg`, board.svg(SHEET.width, SHEET.height, TITLES[number], WHITE));
}
for (const module of ['conditions-a', 'conditions-b']) {
  const file = new URL(`./sheets/${module}.mjs`, import.meta.url);
  if (!existsSync(file)) continue;
  for (const [name, { title, draw }] of Object.entries((await import(file.href)).conditions)) {
    if (!wanted(name)) continue;
    const board = new Board(type);
    draw(board);
    save(`public/drawings/condition-${name}.svg`, board.svg(480, 300, title));
  }
}
const brand = new URL('./brand.mjs', import.meta.url);
if (wanted('brand') && existsSync(brand)) for (const line of await (await import(brand.href)).build()) report.push(line);
console.log(report.join('\n'));
