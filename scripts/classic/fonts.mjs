/** Subsets Besley (SIL OFL 1.1) for the classic site: upright in all weights it uses, and an italic for a few foreign words. Usage: npm run classic:fonts */
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import subsetFont from 'subset-font';

const OUT = 'classic/public/fonts';
const ascii = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('');
const letters = ascii.replace(/[^A-Za-z ,.’]/g, '');
const cuts = [
  { file: 'besley', source: 'Besley.ttf', text: `${ascii}āūĀŪ’‘“”–—…·•×²°©₂é\u00a0`, wght: { min: 400, max: 700 } },
  { file: 'besley-italic', source: 'Besley-Italic.ttf', text: `${letters}āūĀŪ`, wght: 400 },
];
mkdirSync(OUT, { recursive: true });
await Promise.all(
  cuts.map(async ({ file, source, text, wght }) => {
    const options = { targetFormat: 'woff2', variationAxes: { wght }, keepFeatures: ['kern', 'liga', 'mark', 'mkmk', 'ccmp', 'locl', 'tnum', 'lnum', 'pnum', 'calt'], noHinting: true };
    const font = await subsetFont(readFileSync(`data/fonts/${source}`), text, options);
    writeFileSync(`${OUT}/${file}.woff2`, font);
    console.log(file, `${(font.length / 1024).toFixed(1)} KB`);
  }),
);
copyFileSync('data/fonts/Besley-OFL.txt', `${OUT}/OFL.txt`);
