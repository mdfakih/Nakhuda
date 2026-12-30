/**
 * Shapes the word ناخدا (nakhuda) with HarfBuzz and engraves it: nested contour lines fill each stroke,
 * the same technique the map uses for water. Typeface: Gulzar (SIL OFL 1.1).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import * as hb from 'harfbuzzjs';
import { fillMask, insideDistance, isolines, polylineLength, simplifyIndices } from './lib/geometry.mjs';
import { NumberWriter } from './lib/packing.mjs';

const WORD = '\u0646\u0627\u062e\u062f\u0627';
const file = readFileSync('data/fonts/Gulzar.ttf');
const face = new hb.Face(new hb.Blob(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)));
const font = new hb.Font(face);
const buffer = new hb.Buffer();
buffer.addText(WORD);
buffer.guessSegmentProperties();
hb.shape(font, buffer);

const infos = buffer.getGlyphInfos();
const positions = buffer.getGlyphPositions();
const rings = [];
const outline = [];
let penX = 0;
let penY = 0;
infos.forEach((info, i) => {
  const { xAdvance = 0, yAdvance = 0, xOffset = 0, yOffset = 0 } = positions[i];
  const place = (x, y) => [penX + xOffset + x, penY + yOffset + y];
  const tokens = font.glyphToPath(info.codepoint).match(/[MLQCZ]|-?\d+(?:\.\d+)?/g) ?? [];
  let ring = [];
  let current = [0, 0];
  const take = (n) => Array.from({ length: n }, () => place(+tokens.shift(), +tokens.shift()));
  while (tokens.length) {
    const op = tokens.shift();
    if (op === 'M' || op === 'L') {
      [current] = take(1);
      ring.push(current);
      outline.push([op, current]);
    } else if (op === 'Q' || op === 'C') {
      const points = take(op === 'Q' ? 2 : 3);
      const control = [current, ...points];
      for (let k = 1; k <= 14; k++) {
        let level = control;
        while (level.length > 1) level = level.slice(1).map((p, j) => [level[j][0] + (p[0] - level[j][0]) * (k / 14), level[j][1] + (p[1] - level[j][1]) * (k / 14)]);
        ring.push(level[0]);
      }
      outline.push([op, ...points]);
      current = points.at(-1);
    } else {
      rings.push(ring);
      outline.push(['Z']);
      ring = [];
    }
  }
  penX += xAdvance;
  penY += yAdvance;
});

const xs = rings.flat().map((p) => p[0]);
const ys = rings.flat().map((p) => p[1]);
const box = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
const WIDTH = 1500;
/** Positions are kept to a tenth of a cell, and a cell is about a pixel on a full screen. */
const STEPS_PER_CELL = 10;
const PAD = 12;
const scale = (WIDTH - PAD * 2) / (box.x1 - box.x0);
const HEIGHT = Math.ceil((box.y1 - box.y0) * scale + PAD * 2);
const cells = rings.map((r) => r.map(([x, y]) => [(x - box.x0) * scale + PAD, (y - box.y0) * scale + PAD]));

// Winding fill: Nastaliq joins overlap, so rasterise every ring on its own and merge.
const signed = (r) => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
const winding = new Int8Array(WIDTH * HEIGHT);
for (const ring of cells) {
  const mask = fillMask([ring], WIDTH, HEIGHT);
  const sign = Math.sign(signed(ring));
  for (let i = 0; i < mask.length; i++) winding[i] += mask[i] * sign;
}
const mask = Uint8Array.from(winding, (w) => (w ? 1 : 0));
const field = insideDistance(mask, WIDTH, HEIGHT);
const GAP = 5.2;
const deepest = field.reduce((m, v) => Math.max(m, v), 0);
const lines = [];
for (let level = 0.5; level < deepest; level += GAP) {
  for (const line of isolines(field, WIDTH, HEIGHT, level)) {
    if (polylineLength(line) < 9) continue;
    lines.push(simplifyIndices(line, 0.35).map((i) => line[i]));
  }
}
const step = (value) => Math.round(value * STEPS_PER_CELL);
const binary = new NumberWriter()
  .list([STEPS_PER_CELL])
  .list(lines.map((line) => line.length))
  .track(lines.flat().map(([x]) => step(x - WIDTH / 2)))
  .track(lines.flat().map(([, y]) => step(y - HEIGHT / 2)))
  .bytes();
const packed = gzipSync(binary, { level: 9 });
writeFileSync('src/data/word.bin', packed);

const f = (n) => Math.round(n);
const height = box.y1 - box.y0;
const d = outline.map(([op, ...pts]) => op + pts.map(([x, y]) => `${f(x - box.x0)} ${f(box.y1 - y)}`).join(' ')).join('');
writeFileSync('src/data/word-path.json', `${JSON.stringify({ viewBox: `0 0 ${f(box.x1 - box.x0)} ${f(height)}`, d })}\n`);
console.log({ glyphs: infos.length, WIDTH, HEIGHT, deepest: deepest.toFixed(1), lines: lines.length, vertices: lines.reduce((s, l) => s + l.length, 0), kb: (binary.length / 1024).toFixed(0), packedKb: (packed.length / 1024).toFixed(0), path: d.length });
