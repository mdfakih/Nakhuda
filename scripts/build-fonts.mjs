/** Subsets Commissioner (SIL OFL 1.1) into two self-hosted files: flared for display, plain for text. */
import { readFileSync, writeFileSync } from 'node:fs';
import subsetFont from 'subset-font';

const source = readFileSync('data/fonts/Commissioner.ttf');
const ascii = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('');
const text = `${ascii}āūĀŪ’‘“”–—…·•×²°′″©₂→←↓↑½é\u00a0`;
const features = ['kern', 'liga', 'mark', 'mkmk', 'ccmp', 'locl', 'tnum', 'lnum', 'pnum', 'calt'];
const cuts = {
  'commissioner-display': { FLAR: 100, VOLM: 100, wght: { min: 400, max: 800 }, slnt: { min: -12, max: 0 } },
  'commissioner-text': { FLAR: 0, VOLM: 0, wght: { min: 400, max: 700 }, slnt: { min: -12, max: 0 } },
};
await Promise.all(
  Object.entries(cuts).map(async ([name, variationAxes]) => {
    const font = await subsetFont(source, text, { targetFormat: 'woff2', variationAxes, keepFeatures: features, noHinting: true });
    writeFileSync(`public/fonts/${name}.woff2`, font);
    console.log(name, `${(font.length / 1024).toFixed(1)} KB`);
  }),
);
