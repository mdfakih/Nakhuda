/** Text as outlines. The drawings load as images, where a web font is not available. */
import { readFileSync } from 'node:fs';
import opentype from 'opentype.js';
import subsetFont from 'subset-font';

const CHARSET = `${Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('')}×²°–’±·`;
const CUTS = {
  text: { FLAR: 0, VOLM: 0, wght: 480, slnt: 0 },
  bold: { FLAR: 0, VOLM: 0, wght: 680, slnt: 0 },
  slope: { FLAR: 0, VOLM: 0, wght: 440, slnt: -12 },
  title: { FLAR: 100, VOLM: 100, wght: 680, slnt: 0 },
};

/** Loads the four cuts once and returns { width, run }. */
export async function loadType() {
  const source = readFileSync('data/fonts/Commissioner.ttf');
  const fonts = Object.fromEntries(
    await Promise.all(
      Object.entries(CUTS).map(async ([name, variationAxes]) => {
        const sfnt = await subsetFont(source, CHARSET, { targetFormat: 'sfnt', variationAxes, noHinting: true });
        return [name, opentype.parse(sfnt.buffer.slice(sfnt.byteOffset, sfnt.byteOffset + sfnt.byteLength))];
      }),
    ),
  );
  const width = (text, size, cut = 'text') => fonts[cut].getAdvanceWidth(text, size);
  const EM = 500;
  /** Relative outline of one glyph on a 500 unit em, y down. */
  const glyphPath = (glyph) => {
    let [px, py] = [0, 0];
    const step = (x, y) => { const [qx, qy] = [Math.round(x), Math.round(y)]; return [qx - px, qy - py, qx, qy]; };
    const join = (values) => values.reduce((d, v, i) => d + (i && v >= 0 ? ' ' : '') + v, '');
    return glyph.getPath(0, 0, EM).commands.map((k) => {
      if (k.type === 'Z') return 'z';
      const out = [];
      for (const [x, y] of [[k.x1, k.y1], [k.x2, k.y2]]) if (x !== undefined) out.push(...step(x, y).slice(0, 2));
      const [dx, dy, qx, qy] = step(k.x, k.y);
      const absolute = k.type === 'M';
      const last = absolute ? [qx, qy] : [dx, dy];
      [px, py] = [qx, qy];
      if (k.type === 'L' && !dx && !dy) return '';
      return (absolute ? 'M' : k.type.toLowerCase()) + join([...out, ...last]);
    }).join('');
  };
  /** Glyph runs: [{ id, d, x }], x on the same em, so a sheet stores each letter shape once. */
  const run = (text, cut = 'text', anchor = 'start') => {
    const shift = { start: 0, middle: -0.5, end: -1 }[anchor] * width(text, EM, cut);
    const glyphs = [];
    fonts[cut].forEachGlyph(text, shift, 0, EM, undefined, (glyph, x) => {
      const d = glyphPath(glyph);
      if (d) glyphs.push({ id: `${cut[0]}${cut === 'text' ? 'x' : ''}${glyph.index}`, d, x: Math.round(x) });
    });
    return glyphs;
  };
  return { width, run, em: EM };
}
