/** A small SVG drawing board: paths, hatches, text outlines. Presentation attributes only, so a strict CSP holds. */
import { hatchLines, rng } from './hatch.mjs';

export const INK = '#0B2A33';
export const SHOAL = '#8CC6D6';
export const PALE = '#CFE6EC';
export const BUFF = '#F0D788';
export const MAGENTA = '#B5135F';
export const WHITE = '#FFFFFF';

/** Line weights in sheet units. Cut heaviest, then profile, then seen edges, then notes. */
export const W = { cut: 4.2, profile: 2.6, edge: 1.7, light: 1.15, hair: 0.8 };

const n = (v) => {
  const r = Math.round(v * 10) / 10;
  return Object.is(r, -0) ? '0' : String(r);
};
/** Rounds every number inside a string of path data or dashes. */
const tidy = (text) => text.replace(/-?\d+\.\d+(?:e-?\d+)?/g, (v) => n(Number(v)));
const tenth = (v) => Math.round(v * 10);
const short = (t) => String(t / 10).replace(/^(-?)0\./, '$1.');
const pair = (dx, dy) => `${short(dx)}${dy < 0 ? '' : ' '}${short(dy)}`;
/** Relative path data on a 0.1 grid. Steps are taken between rounded points, so error never adds up. */
export function pathOf(points, close = false) {
  let [px, py] = [tenth(points[0][0]), tenth(points[0][1])];
  let d = `M${short(px)} ${short(py)}`;
  for (const [x, y] of points.slice(1)) {
    const [qx, qy] = [tenth(x), tenth(y)];
    const [dx, dy] = [qx - px, qy - py];
    if (dx || dy) d += dy === 0 ? `h${short(dx)}` : dx === 0 ? `v${short(dy)}` : `l${pair(dx, dy)}`;
    [px, py] = [qx, qy];
  }
  return close ? `${d}Z` : d;
}

/** A pen line through the midpoints of the same steps. Joins are smooth, so a freehand line shows no corners. */
export function softPathOf(points) {
  if (points.length < 4) return pathOf(points);
  const mids = points.slice(1).map(([x, y], i) => [(x + points[i][0]) / 2, (y + points[i][1]) / 2]);
  let [px, py] = [tenth(points[0][0]), tenth(points[0][1])];
  const from = ([x, y]) => [tenth(x) - px, tenth(y) - py];
  const move = (letter, to, control) => {
    const [dx, dy] = from(to);
    const text = `${letter}${control ? `${pair(...from(control))} ` : ''}${pair(dx, dy)}`;
    [px, py] = [px + dx, py + dy];
    return text;
  };
  return [`M${short(px)} ${short(py)}`, move('l', mids[0]), move('q', mids[1], points[1]), ...mids.slice(2).map((p) => move('t', p)), move('l', points.at(-1))].join('');
}

/** Same winding for every filled shape, so shapes that touch can share one path without seams. */
function wound(points) {
  const area = points.reduce((sum, [x, y], i) => { const [u, v] = points[(i + 1) % points.length]; return sum + x * v - u * y; }, 0);
  return area < 0 ? [...points].reverse() : points;
}

export class Board {
  constructor(type) {
    this.type = type;
    this.items = [];
    this.glyphs = new Map();
    this.random = rng(7);
  }

  /** Neighbouring marks with equal attributes share one element, which keeps files small. */
  add(d, attributes, union = false) {
    const key = Object.entries(attributes)
      .filter(([, v]) => v !== undefined && v !== null)
      .map(([k, v]) => ` ${k}="${typeof v === 'number' ? n(v) : k === 'stroke-dasharray' ? tidy(v) : v}"`)
      .join('');
    const last = this.items.at(-1);
    if (last?.key === key && (union ? last.union : !attributes.fill?.startsWith?.('#'))) last.d += d;
    else this.items.push({ key, d, union });
    return this;
  }

  stroke(points, w = W.edge, { close = false, color = INK, dash, fill = 'none', cap, opacity } = {}) {
    return this.add(pathOf(points, close), {
      fill, stroke: color, 'stroke-width': w, 'stroke-dasharray': dash, 'stroke-linecap': cap ?? (dash ? undefined : 'round'), 'stroke-linejoin': 'round', opacity,
    });
  }

  /** Freehand curve through points. */
  soft(points, w = W.edge, { color = INK, dash } = {}) {
    return this.add(softPathOf(points), { fill: 'none', stroke: color, 'stroke-width': w, 'stroke-dasharray': dash, 'stroke-linecap': dash ? undefined : 'round', 'stroke-linejoin': 'round' });
  }

  line(x1, y1, x2, y2, w = W.edge, options = {}) {
    return this.stroke([[x1, y1], [x2, y2]], w, options);
  }

  fill(points, color = INK, opacity) {
    return this.add(pathOf(wound(points), true), { fill: color, opacity }, opacity === undefined);
  }

  rect(x, y, w, h, { fill = 'none', color = INK, weight = W.edge, dash, opacity } = {}) {
    const points = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
    return weight ? this.stroke(points, weight, { close: true, color, fill, dash, opacity }) : this.fill(points, fill, opacity);
  }

  circle(cx, cy, r, { fill = 'none', color = INK, weight = W.edge, dash, opacity } = {}) {
    const d = `M${n(cx - r)} ${n(cy)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0Z`;
    return this.add(d, weight ? { fill, stroke: color, 'stroke-width': weight, 'stroke-dasharray': dash, opacity } : { fill, opacity });
  }

  /** Arc through angles in degrees, screen sense (y down). */
  arc(cx, cy, r, from, to, w = W.light, { color = INK, dash } = {}) {
    const at = (a) => [cx + r * Math.cos((a * Math.PI) / 180), cy + r * Math.sin((a * Math.PI) / 180)];
    const [a, b] = [at(from), at(to)];
    const d = `M${n(a[0])} ${n(a[1])}A${n(r)} ${n(r)} 0 ${Math.abs(to - from) > 180 ? 1 : 0} ${to > from ? 1 : 0} ${n(b[0])} ${n(b[1])}`;
    return this.add(d, { fill: 'none', stroke: color, 'stroke-width': w, 'stroke-dasharray': dash, 'stroke-linecap': 'round' });
  }

  curve(d, w = W.edge, { color = INK, fill = 'none', dash } = {}) {
    return this.add(tidy(d), { fill, stroke: w ? color : undefined, 'stroke-width': w || undefined, 'stroke-dasharray': dash, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  }

  hatch(rings, { angle = 45, gap = 8, w = W.hair, color = INK, offset = 0 } = {}) {
    for (const [a, b] of hatchLines(rings, angle, gap, offset)) this.stroke([a, b], w, { color, cap: 'butt' });
    return this;
  }

  text(string, x, y, size = 17, { cut = 'text', anchor = 'start', color = INK, rotate = 0 } = {}) {
    const uses = this.type.run(string, cut, anchor).map(({ id, d, x: at }) => {
      this.glyphs.set(id, d);
      return `<use href="#${id}"${at ? ` x="${at}"` : ''}/>`;
    });
    const turn = rotate ? `rotate(${n(rotate)})` : '';
    this.items.push({ markup: `<g fill="${color}" transform="translate(${n(x)} ${n(y)})${turn}scale(${Math.round((size / this.type.em) * 1e4) / 1e4})">${uses.join('')}</g>` });
    return this;
  }

  /** Clears a patch of paper behind a label. */
  label(string, x, y, size = 17, options = {}) {
    const width = this.type.width(string, size, options.cut);
    const left = { start: 0, middle: -0.5, end: -1 }[options.anchor ?? 'start'] * width;
    const paper = options.paper ?? WHITE;
    this.rect(x + left - 4, y - size * 0.8, width + 8, size * 1.06, { fill: paper, weight: 0 });
    return this.text(string, x, y, size, options);
  }

  svg(width, height, title, background) {
    const back = background ? `<path fill="${background}" d="M0 0H${width}V${height}H0Z"/>` : '';
    const defs = [...this.glyphs].map(([id, d]) => `<path id="${id}" d="${d}"/>`).join('');
    // What most strokes share sits once on the group around them.
    const lean = (key) => {
      if (!key.includes(' stroke=')) return key;
      const cap = key.includes('stroke-linecap') ? '' : ' stroke-linecap="butt"';
      return key.replace(' fill="none"', '').replace(' stroke-linecap="round"', '').replace(' stroke-linejoin="round"', '') + cap;
    };
    const marks = this.items.map(({ key, d, markup }) => markup ?? `<path${lean(key)} d="${d}"/>`).join('');
    const body = `<g fill="none" stroke-linecap="round" stroke-linejoin="round">${marks}</g>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"><title>${title}</title>${defs ? `<defs>${defs}</defs>` : ''}${back}${body}</svg>\n`;
  }
}

export const SHEET = { width: 1448, height: 1024, margin: 26 };

/** Border and title block every stage sheet shares. */
export function frame(board, { number, title, scale }) {
  const { width, height, margin } = SHEET;
  board.rect(margin, margin, width - margin * 2, height - margin * 2, { weight: W.profile });
  const block = { w: 372, h: 92 };
  const x = width - margin - block.w;
  const y = height - margin - block.h;
  board.rect(x, y, block.w, block.h, { fill: WHITE, weight: W.profile });
  board.line(x, y + 58, x + block.w, y + 58, W.light);
  board.line(x + 186, y + 58, x + 186, y + block.h, W.light);
  board.text(title, x + 16, y + 39, 27, { cut: 'title' });
  board.text(`Sheet ${number} of 7`, x + 16, y + 81, 16);
  board.text(scale, x + 202, y + 81, 16);
  return { x, y, ...block };
}
