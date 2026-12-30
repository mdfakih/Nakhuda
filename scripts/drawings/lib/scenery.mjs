/** People, trees and street things that give a drawing its scale. All sizes in metres. */
import { INK, MAGENTA, PALE, W, WHITE } from './sheet.mjs';

const f = (v) => Math.round(v * 10) / 10;

/** Closed or open Catmull-Rom curve as cubic path data. */
export function smooth(points, close = true, tension = 1) {
  const n = points.length;
  const p = (i) => (close ? points[(i + n) % n] : points[Math.max(0, Math.min(n - 1, i))]);
  let d = `M${f(points[0][0])} ${f(points[0][1])}`;
  for (let i = 0; i < (close ? n : n - 1); i++) {
    const [a, b, c, e] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
    const k = tension / 6;
    d += `C${f(b[0] + (c[0] - a[0]) * k)} ${f(b[1] + (c[1] - a[1]) * k)} ${f(c[0] - (e[0] - b[0]) * k)} ${f(c[1] - (e[1] - b[1]) * k)} ${f(c[0])} ${f(c[1])}`;
  }
  return close ? `${d}Z` : d;
}

const BODIES = {
  // Half-metre wide outlines, feet at zero, facing right.
  stand: [[-0.16, 0], [-0.05, 0], [-0.03, 0.42], [0.0, 0.8], [0.03, 0.42], [0.05, 0], [0.18, 0], [0.13, 0.05], [0.14, 0.48], [0.17, 0.86], [0.2, 0.8], [0.25, 0.82], [0.24, 1.1], [0.21, 1.38], [0.1, 1.46], [0.05, 1.5], [-0.05, 1.5], [-0.1, 1.46], [-0.21, 1.38], [-0.24, 1.1], [-0.25, 0.82], [-0.2, 0.8], [-0.17, 0.86], [-0.14, 0.48], [-0.13, 0.05]],
  walk: [[-0.38, 0.03], [-0.26, 0], [-0.13, 0.4], [0.01, 0.78], [0.14, 0.42], [0.2, 0.02], [0.4, 0], [0.31, 0.06], [0.25, 0.46], [0.17, 0.88], [0.26, 0.84], [0.33, 0.9], [0.25, 1.12], [0.17, 1.4], [0.08, 1.47], [0.05, 1.5], [-0.04, 1.5], [-0.09, 1.46], [-0.19, 1.36], [-0.27, 1.08], [-0.33, 0.86], [-0.27, 0.82], [-0.18, 0.98], [-0.15, 0.84], [-0.22, 0.44]],
  robe: [[-0.24, 0.02], [0.24, 0.02], [0.2, 0.5], [0.16, 0.95], [0.22, 0.9], [0.22, 1.12], [0.17, 1.38], [0.11, 1.5], [0.13, 1.6], [0.08, 1.7], [-0.03, 1.72], [-0.12, 1.65], [-0.13, 1.5], [-0.2, 1.36], [-0.25, 1.05], [-0.25, 0.6]],
  reach: [[-0.16, 0], [-0.04, 0], [-0.02, 0.42], [0.01, 0.8], [0.05, 0.42], [0.08, 0], [0.2, 0], [0.15, 0.05], [0.15, 0.48], [0.16, 0.9], [0.18, 1.18], [0.4, 1.3], [0.55, 1.5], [0.5, 1.55], [0.34, 1.42], [0.1, 1.46], [0.05, 1.5], [-0.05, 1.5], [-0.1, 1.46], [-0.21, 1.38], [-0.24, 1.1], [-0.25, 0.82], [-0.2, 0.8], [-0.16, 0.9], [-0.14, 0.48], [-0.13, 0.05]],
};

/** at(x, z) maps metres to the sheet; face 1 looks right, -1 left. */
export function person(board, at, x, z, { pose = 'stand', height = 1.7, face = 1, color = INK, helmet } = {}) {
  const k = height / 1.75;
  const to = ([px, pz]) => at(x + px * k * face, z + pz * k);
  board.curve(smooth(BODIES[pose].map(to), true, 0.7), 0, { fill: color });
  const [hx, hy] = to([0.02, 1.62]);
  if (pose !== 'robe') board.circle(hx, hy, 0.115 * k * at.scale, { fill: color, weight: 0 });
  if (helmet) {
    const r = 0.15 * k * at.scale;
    board.curve(`M${f(hx - r)} ${f(hy - r * 0.15)}a${f(r)} ${f(r)} 0 0 1 ${f(2 * r)} 0h${f(r * 0.4 * face)}v${f(r * 0.18)}h${f(-2 * r - r * 0.4 * face)}Z`, 0.7, { fill: helmet });
  }
}

/** Leaf mass drawn as a run of small bumps, the way a draughtsman rolls the pen. */
export function canopy(board, cx, cy, rx, ry, random, fill, w, bumps = 17) {
  const edge = Array.from({ length: bumps }, (_, i) => {
    const a = ((i + (random() - 0.5) * 0.35) / bumps) * Math.PI * 2;
    const r = 0.9 + random() * 0.14;
    return [cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r];
  });
  let d = `M${f(edge[0][0])} ${f(edge[0][1])}`;
  for (let i = 1; i <= bumps; i++) {
    const [p, q] = [edge[i - 1], edge[i % bumps]];
    const r = Math.hypot(q[0] - p[0], q[1] - p[1]) * 0.56;
    d += `A${f(r)} ${f(r)} 0 0 1 ${f(q[0])} ${f(q[1])}`;
  }
  board.curve(`${d}Z`, w, { fill });
}

export function tree(board, at, x, z, { height = 7, spread = 2.4, fill = PALE, w = W.light, leaves = 60 } = {}) {
  const s = at.scale;
  const [bx, by] = at(x, z);
  const trunk = height * 0.42 * s;
  const top = [bx + s * 0.1, by - trunk];
  const limb = (dx, dy, width) => board.curve(`M${f(top[0])} ${f(top[1] + s * 0.3)}Q${f(top[0] + dx * 0.3)} ${f(top[1] - dy * 0.5)} ${f(top[0] + dx)} ${f(top[1] - dy)}`, width);
  const cy = by - height * 0.68 * s;
  canopy(board, bx, cy, spread * s, height * 0.33 * s, board.random, fill, w);
  board.curve(`M${f(bx - s * 0.17)} ${f(by)}Q${f(bx - s * 0.05)} ${f(by - trunk * 0.5)} ${f(top[0] - s * 0.1)} ${f(top[1])}L${f(top[0] + s * 0.08)} ${f(top[1])}Q${f(bx + s * 0.08)} ${f(by - trunk * 0.5)} ${f(bx + s * 0.2)} ${f(by)}Z`, 0, { fill: INK });
  limb(-spread * 0.55 * s, height * 0.26 * s, W.profile);
  limb(spread * 0.5 * s, height * 0.3 * s, W.profile);
  limb(spread * 0.05 * s, height * 0.4 * s, W.edge);
  for (let i = 0; i < leaves; i++) {
    const a = board.random() * 6.283;
    const r = Math.sqrt(board.random()) * 0.84;
    const [lx, ly] = [bx + Math.cos(a) * r * spread * s, cy + Math.sin(a) * r * height * 0.31 * s];
    const l = s * (0.1 + board.random() * 0.08);
    board.curve(`M${f(lx - l)} ${f(ly)}q${f(l)} ${f(-l * 1.2)} ${f(l * 2)} 0`, W.hair);
  }
}

export function palm(board, at, x, z, { height = 8, lean = 0.6, w = W.edge } = {}) {
  const s = at.scale;
  const [bx, by] = at(x, z);
  const [tx, ty] = [bx + lean * s, by - height * s];
  board.curve(`M${f(bx - s * 0.13)} ${f(by)}Q${f(bx)} ${f(by - height * s * 0.6)} ${f(tx - s * 0.06)} ${f(ty)}L${f(tx + s * 0.06)} ${f(ty)}Q${f(bx + s * 0.16)} ${f(by - height * s * 0.55)} ${f(bx + s * 0.15)} ${f(by)}Z`, 0, { fill: INK });
  for (const [dx, dy, drop] of [[-1.9, 0.5, 1.2], [-1.5, 1.25, 0.6], [-0.6, 1.7, 0.1], [0.7, 1.7, 0.1], [1.55, 1.2, 0.6], [1.95, 0.45, 1.25], [-1.25, -0.2, 1.3], [1.3, -0.2, 1.3]]) {
    const end = [tx + dx * s, ty - (dy - drop * 0.7) * s];
    const mid = [tx + dx * 0.5 * s, ty - (dy + 0.35) * s];
    board.curve(`M${f(tx)} ${f(ty)}Q${f(mid[0])} ${f(mid[1])} ${f(end[0])} ${f(end[1])}`, w);
    for (let i = 2; i < 11; i++) {
      const t = i / 11;
      const q = (a, b, c) => (1 - t) ** 2 * a + 2 * t * (1 - t) * b + t * t * c;
      const [px, py] = [q(tx, mid[0], end[0]), q(ty, mid[1], end[1])];
      const l = s * 0.5 * Math.sin(Math.PI * Math.min(0.92, t + 0.12));
      board.line(px, py, px + Math.sign(dx) * l * 0.35, py + l, W.hair);
    }
  }
}

/** Parked scooter, side view, nose to the right when face is 1. */
export function scooter(board, at, x, z, { face = 1, fill = WHITE } = {}) {
  const to = (px, pz) => at(x + px * face, z + pz);
  const s = at.scale;
  for (const wx of [-0.55, 0.62]) {
    board.circle(...to(wx, 0.23), 0.23 * s, { fill: INK, weight: 0 });
    board.circle(...to(wx, 0.23), 0.1 * s, { fill: WHITE, weight: 0 });
  }
  const body = [[-0.88, 0.52], [-0.72, 0.78], [-0.2, 0.8], [-0.08, 0.7], [-0.02, 0.36], [0.24, 0.34], [0.4, 0.62], [0.46, 0.98], [0.56, 0.98], [0.6, 0.62], [0.74, 0.44], [0.5, 0.4], [0.3, 0.22], [-0.25, 0.2], [-0.42, 0.44], [-0.74, 0.44]].map(([a, b]) => to(a, b));
  board.curve(smooth(body, true, 0.8), W.light, { fill });
  board.curve(smooth([[-0.82, 0.8], [-0.4, 0.88], [-0.1, 0.8], [-0.2, 0.76], [-0.75, 0.74]].map(([a, b]) => to(a, b)), true, 0.8), 0, { fill: INK });
  board.line(...to(0.5, 0.98), ...to(0.38, 1.06), W.edge);
}

export const flag = (board, x, y, number, { mast = 52, face = 1 } = {}) => {
  board.line(x, y, x, y - mast, W.edge, { color: MAGENTA });
  board.fill([[x, y - mast], [x + 34 * face, y - mast + 12], [x, y - mast + 24]], MAGENTA);
  board.circle(x, y, 4, { fill: MAGENTA, weight: 0 });
  board.text(String(number), x + 5 * face + (face < 0 ? -1 : 0), y - mast + 17, 14.5, { cut: 'bold', color: WHITE, anchor: face < 0 ? 'end' : 'start' });
};
