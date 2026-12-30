/** Draws the street of the cover and the two projects, and prints the condition diagrams in the classic inks. Usage: npm run classic:drawings */
import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { Board } from '../drawings/lib/sheet.mjs';
import { ESTATES, drawEstate } from './estates.mjs';
import { COVER, MADDER, PRINT, printIn } from './inks.mjs';
import { LENGTH, drawStreet } from './street.mjs';

const OUT = 'classic/public';
for (const folder of ['drawings', 'brand']) mkdirSync(`${OUT}/${folder}`, { recursive: true });
const save = (file, text) => {
  writeFileSync(`${OUT}/${file}`, text);
  console.log(file, `${(Buffer.byteLength(text) / 1024).toFixed(0)} KB`);
};

// No lettering in these, so the board needs no type.
const draw = (inks, title, background, make) => {
  const board = new Board(null);
  const { width, height } = make(board);
  return printIn(inks, board.svg(Math.round(width), Math.round(height), title, background));
};

save('drawings/street.svg', draw(COVER, 'A street of sheds, houses and flats', null, (board) => drawStreet(board, 0, LENGTH)));
save('drawings/street-short.svg', draw(COVER, 'A street of houses and flats', null, (board) => drawStreet(board, 29.6, 36)));
for (const [name, estate] of Object.entries(ESTATES)) {
  save(`drawings/${name}.svg`, draw(PRINT, estate.title, '#FFFFFF', (board) => drawEstate(board, estate, estate.narrow)));
  if (estate.wide > estate.narrow) save(`drawings/${name}-wide.svg`, draw(PRINT, estate.title, '#FFFFFF', (board) => drawEstate(board, estate, estate.wide)));
}
for (const file of readdirSync('public/drawings').filter((name) => /^condition-.*\.svg$/.test(name))) {
  save(`drawings/${file}`, printIn(PRINT, readFileSync(`public/drawings/${file}`, 'utf8')));
}
copyFileSync('public/brand/word.svg', `${OUT}/brand/word.svg`);
const tab = readFileSync('public/favicon.svg', 'utf8');
save('favicon.svg', printIn({ '#F0D788': MADDER, '#0B2A33': '#FFFFFF' }, tab));
