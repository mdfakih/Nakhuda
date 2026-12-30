/** Construction: long section A-A at x = 5.95 m, half built, 1:75 at A3. */
import { LEVEL, PLOT } from '../lib/building.mjs';
import { concrete } from '../lib/hatch.mjs';
import { drafter, view } from '../lib/plan.mjs';
import { flag, person } from '../lib/scenery.mjs';
import { BUFF, INK, MAGENTA, PALE, SHOAL, W, WHITE, frame } from '../lib/sheet.mjs';

const at = view(366, 838, 45.97, 'plain'); // y (depth) runs right, z up
const FRONT = [0, 5.145]; // the two halves either side of the court
const BACK = [8.145, 13.5];
const BATHS = [[3.795, 4.995], [8.295, 9.495]];

/** Slab with its edge beams and the sunken bath floor, one casting. */
function slab(board, [a, b], z, state) {
  const bath = BATHS.find(([p, q]) => p >= a && q <= b);
  const [t, sunk, deep] = [LEVEL.slab, 0.2, LEVEL.beam];
  const front = a === 0;
  const [wa, wb] = front ? [0.23, 0.15] : [0.15, 0.23];
  const top = front
    ? [[a, z], [bath[0], z], [bath[0], z - sunk], [bath[1], z - sunk], [bath[1], z], [b, z]]
    : [[a, z], [bath[0], z], [bath[0], z - sunk], [bath[1], z - sunk], [bath[1], z], [b, z]];
  const under = front
    ? [[b, z - deep], [b - wb, z - deep], [b - wb, z - sunk - t], [bath[0] - 0.12, z - sunk - t], [bath[0] - 0.12, z - t], [a + wa, z - t], [a + wa, z - deep], [a, z - deep]]
    : [[b, z - deep], [b - wb, z - deep], [b - wb, z - t], [bath[1] + 0.12, z - t], [bath[1] + 0.12, z - sunk - t], [a + wa, z - sunk - t], [a + wa, z - deep], [a, z - deep]];
  const ring = [...top, ...under].map(([y, h]) => at(y, h));
  board.stroke(ring, W.profile, { close: true, fill: WHITE });
  concrete(board, ring, { gap: 9, size: 3 });
  if (state === 'wet') {
    const pond = (p, q, h) => board.fill([at(p, h), at(q, h), at(q, h + 0.09), at(p, h + 0.09)], SHOAL);
    pond(a + 0.15, bath[0] - 0.1, z);
    pond(bath[1] + 0.1, b - 0.15, z);
    for (const y of [a + 0.08, bath[0] - 0.05, bath[1] + 0.05, b - 0.08]) board.fill([at(y - 0.06, z), at(y + 0.06, z), at(y + 0.04, z + 0.12), at(y - 0.04, z + 0.12)], INK);
  }
}

const brick = (board, y0, y1, z0, z1) => {
  const ring = [at(y0, z0), at(y1, z0), at(y1, z1), at(y0, z1)];
  board.stroke(ring, W.edge, { close: true, fill: WHITE });
  board.hatch([ring], { angle: -45, gap: 5, w: W.hair });
};
const chajja = (board, z, sign, y) => board.stroke([[y, z + 0.12], [y - sign * LEVEL.chajja, z + 0.08], [y - sign * LEVEL.chajja, z], [y, z]].map(([a, b]) => at(a, b)), W.edge, { close: true, fill: INK });

function ground(board) {
  const d = drafter(board, at);
  const soil = [[-6.6, 0], [15.9, 0], [15.9, -0.5], [-6.6, -0.5]];
  const strokes = [];
  for (let y = -6.4; y < 15.8; y += 0.62) for (let k = 0; k < 3; k++) strokes.push([y + k * 0.11, -0.08, y + k * 0.11 - 0.24, -0.34]);
  for (const s of strokes) if (!(s[0] > 0 && s[0] < 13.6) && s[0] < 14.1) d.line(...s, W.hair);
  d.line(soil[0][0], 0, 0, 0, W.cut);
  d.line(13.5, 0, soil[1][0], 0, W.cut);
  // Filling and ground slab.
  for (const [a, b, z] of [[0.23, 4.995, 0.6], [5.145, 8.145, 0.45], [8.295, 13.27, 0.6]]) {
    d.box(a, z - 0.12, b, z, W.edge, { fill: WHITE });
    concrete(board, [at(a, z - 0.12), at(b, z - 0.12), at(b, z), at(a, z)], { gap: 6, size: 2 });
    board.hatch([[at(a, z - 0.12), at(b, z - 0.12), at(b, z - 0.42), at(a, z - 0.42)]], { angle: 60, gap: 9, w: 0.6 });
  }
  for (const y of [0, 4.995, 8.145, 13.27]) {
    const w = y === 0 || y > 13 ? 0.23 : 0.15;
    const ring = [at(y, 0.6), at(y + w, 0.6), at(y + w, 0.05), at(y, 0.05)];
    board.stroke(ring, W.profile, { close: true, fill: WHITE });
    concrete(board, ring, { gap: 8, size: 3 });
  }
  // Footings stand on the column lines beyond the cut, so they are dashed.
  for (const y of [0.225, 5.07, 9.68, 13.275]) {
    d.path([[y - 0.225, 0.05], [y - 0.225, -1.2], [y - 0.75, -1.38], [y - 0.75, -1.65], [y + 0.75, -1.65], [y + 0.75, -1.38], [y + 0.225, -1.2], [y + 0.225, 0.05]], W.light, { dash: '7 4' });
    d.line(y - 0.85, -1.75, y + 0.85, -1.75, W.light, { dash: '7 4' });
  }
  const steps = [[0, 0.6], [-0.3, 0.6], [-0.3, 0.45], [-0.6, 0.45], [-0.6, 0.3], [-0.9, 0.3], [-0.9, 0.15], [-1.2, 0.15], [-1.2, 0], [0, 0]].map(([y, z]) => at(y, z));
  board.stroke(steps, W.edge, { close: true, fill: WHITE });
  concrete(board, steps, { gap: 10, size: 3 });
}

/** Seen past the cut, through the open court: the far edge of each floor and the stair. */
function beyond(board) {
  const d = drafter(board, at);
  const look = { color: SHOAL };
  for (const z of [3.9, 6.9]) for (const h of [z, z - LEVEL.beam]) d.line(5.145, h, 8.145, h, W.edge, look);
  for (const [base, rise] of [[0.6, 3.3], [3.9, 3]]) {
    const r = rise / 18;
    const up = [[6.4, base]];
    for (let i = 0; i < 9; i++) up.push([6.4 + i * 0.25, base + r * (i + 1)], [6.4 + Math.min(i + 1, 8) * 0.25, base + r * (i + 1)]);
    const back = [[8.145, base + r * 10]];
    for (let i = 1; i < 9; i++) back.push([8.4 - i * 0.25, base + r * (9 + i)], [8.4 - i * 0.25, base + r * (10 + i)]);
    d.path(up.filter(([y]) => y <= 8.15), W.light, look);
    d.path(back, W.light, look);
    d.line(6.5, base - 0.15 + r, 8.145, base + r * 7.1, W.light, look);
  }
  for (const z of [9.9, 12.9]) d.line(5.145, z, 8.145, z, W.hair, { dash: '9 7' });
}

function groundFloor(board) {
  const d = drafter(board, at);
  // Seen beyond: columns on line B and the wall behind.
  for (const y of [5.07, 9.68]) d.box(y - 0.225, 0.6, y + 0.225, 3.45, W.light);
  d.box(1.0, 0.6, 2.0, 2.7, W.hair);
  brick(board, 4.995, 5.145, 0.6, 3.45);
  brick(board, 8.145, 8.295, 0.6, 2.25);
  brick(board, 9.495, 9.61, 0.6, 1.8);
  brick(board, 13.27, 13.5, 0.6, 1.5);
  brick(board, 13.27, 13.5, 2.85, 3.45);
  board.fill([at(13.27, 2.7), at(13.5, 2.7), at(13.5, 2.85), at(13.27, 2.85)], INK);
  chajja(board, 3.05, 1, 0);
  board.fill([at(0, 3.05), at(0.23, 3.05), at(0.23, 3.17), at(0, 3.17)], INK);
  brick(board, 0, 0.23, 3.17, 3.45);
  // Bricks waiting beside the wall being built.
  for (let row = 0; row < 5; row++) for (let i = 0; i < 6; i++) d.box(10.5 + i * 0.23 + (row % 2) * 0.05, 0.6 + row * 0.11, 10.7 + i * 0.23 + (row % 2) * 0.05, 0.7 + row * 0.11, 0.6);
  person(board, at, 9.95, 0.6, { pose: 'reach', face: -1, helmet: BUFF, height: 1.66 });
  person(board, at, 12.35, 0.6, { pose: 'walk', face: -1, helmet: BUFF, height: 1.62 });
}

function props(board, [a, b]) {
  const d = drafter(board, at);
  const bath = BATHS.find(([p, q]) => p >= a && q <= b);
  const soffit = (y) => (y > bath[0] - 0.12 && y < bath[1] + 0.12 ? 6.55 : 6.75);
  const start = a + (a === 0 ? 0.55 : 0.5);
  for (let y = start; y < b - 0.25; y += 0.84) {
    const top = soffit(y) - 0.13;
    d.line(y, 3.96, y, top, W.profile);
    d.line(y - 0.03, 5.3, y + 0.09, 5.3, W.edge);
    d.line(y - 0.12, 3.95, y + 0.12, 3.95, W.edge);
    d.line(y - 0.12, top, y + 0.12, top, W.edge);
  }
  const deck = (y0, y1, z) => d.box(y0, z - 0.12, y1, z, W.light, { fill: BUFF });
  const [lo, hi] = [a + (a === 0 ? 0.24 : 0.16), b - (a === 0 ? 0.16 : 0.24)];
  if (a === 0) { deck(lo, bath[0] - 0.13, 6.75); deck(bath[0] - 0.12, hi, 6.55); } else { deck(lo, bath[1] + 0.12, 6.55); deck(bath[1] + 0.13, hi, 6.75); }
  d.line(start - 0.1, 5.0, b - 0.35, 5.0, W.hair);
}

function secondFloor(board) {
  const d = drafter(board, at);
  const z = 6.9;
  for (const [y, state] of [[0.225, 'bars'], [5.07, 'bars'], [9.68, 'form'], [13.275, 'form']]) {
    const bars = [-0.17, -0.06, 0.06, 0.17];
    const top = state === 'bars' ? 9.7 : 10.6;
    for (const o of bars) d.line(y + o, z, y + o * (state === 'bars' ? 1.12 : 1), top + (o > 0 ? 0.1 : 0), W.edge);
    if (state === 'bars') for (let h = z + 0.1; h < 9.4; h += 0.2) d.line(y - 0.2, h, y + 0.2, h, W.hair);
    else {
      d.box(y - 0.28, z, y + 0.28, 9.45, W.edge, { fill: BUFF });
      for (const h of [7.3, 7.9, 8.5, 9.1]) d.box(y - 0.36, h - 0.05, y + 0.36, h + 0.05, W.light, { fill: WHITE });
      const lean = y > 12 ? -1 : 1;
      d.line(y + lean * 0.28, 8.6, y + lean * 1.45, z + 0.1, W.edge);
    }
  }
  // What is still to come.
  const dash = { dash: '9 7' };
  for (const [a, b] of [FRONT, BACK]) {
    d.box(a, 9.75, b, 9.9, W.hair, dash);
    d.box(a, 12.75, b, 12.9, W.hair, dash);
  }
  d.path([[0, 9.9], [0, 14], [0.23, 14], [0.23, 12.9]], W.hair, dash);
  d.path([[13.5, 9.9], [13.5, 14], [13.27, 14], [13.27, 12.9]], W.hair, dash);
  d.path([[5.05, 12.9], [5.05, 15.3], [9.75, 15.3], [9.75, 12.9]], W.hair, dash);
  person(board, at, 2.3, z, { pose: 'walk', helmet: BUFF, height: 1.68 });
  person(board, at, 11.3, z, { pose: 'reach', face: -1, helmet: BUFF, height: 1.66 });
}

function scaffold(board) {
  const d = drafter(board, at);
  const poles = [-0.95, -1.95];
  for (const y of poles) d.line(y, y > -1.2 ? 0.15 : 0, y, 8.7, W.profile);
  for (let z = 1.9; z < 8.6; z += 1.7) {
    d.line(-2.1, z, 0, z, W.edge);
    d.box(-2.0, z + 0.03, -0.9, z + 0.1, W.light, { fill: BUFF });
    d.line(-2.05, z + 1, -0.9, z + 1, W.hair);
  }
  d.line(-1.95, 0.1, -0.95, 1.9, W.light);
  d.line(-0.95, 1.9, -1.95, 3.6, W.light);
  d.line(-1.95, 3.6, -0.95, 5.3, W.light);
  d.line(-0.95, 5.3, -1.95, 7.0, W.light);
  person(board, at, -1.45, 5.4, { pose: 'reach', helmet: BUFF, height: 1.64 });
}

function hoist(board) {
  const d = drafter(board, at);
  for (const y of [5.6, 7.35]) d.line(y, 0.45, y, 9.9, W.edge);
  for (let z = 0.45; z < 9.3; z += 1.35) { d.line(5.6, z, 7.35, z, W.hair); d.line(5.6, z, 7.35, z + 1.35, W.hair); }
  d.line(5.4, 9.9, 7.55, 9.9, W.profile);
  d.circle(6.48, 9.68, 0.16, { fill: WHITE, weight: W.edge });
  d.line(6.48, 9.52, 6.48, 6.0, W.light);
  d.path([[5.75, 4.72], [6.48, 6.0], [7.2, 4.72]], W.light);
  d.box(5.7, 4.58, 7.25, 4.72, W.edge, { fill: BUFF });
  // Barrow of concrete on the platform.
  d.path([[6.05, 5.25], [6.9, 5.25], [6.7, 4.95], [6.25, 4.95]], W.edge, { close: true, fill: WHITE });
  d.circle(6.2, 4.84, 0.12, { fill: INK, weight: 0 });
  d.line(6.7, 4.98, 7.1, 5.18, W.edge);
}

function yard(board) {
  const d = drafter(board, at);
  board.curve(`M${at(-4.95, 0).join(' ')}Q${at(-4.3, 1.0).join(' ')} ${at(-3.6, 0).join(' ')}Z`, W.light, { fill: PALE });
  const drum = at(-5.65, 0.98);
  board.circle(...drum, 24, { fill: WHITE, weight: W.edge });
  board.circle(drum[0], drum[1], 13, { weight: W.light });
  d.line(-6.1, 0.45, -5.2, 0.45, W.profile);
  for (const y of [-6.0, -5.3]) d.circle(y, 0.2, 0.2, { fill: INK, weight: 0 });
  for (const y of [-5.95, -5.35]) d.line(y, 0.45, -5.65, 0.98, W.edge);
  // The architect, with the drawing in hand.
  person(board, at, -2.95, 0, { pose: 'reach', height: 1.74, helmet: WHITE, color: MAGENTA });
  d.path([[-2.52, 1.3], [-1.98, 1.55], [-2.12, 1.86], [-2.66, 1.6]], W.light, { close: true, fill: WHITE });
  d.line(-2.5, 1.42, -2.12, 1.6, W.hair);
  d.line(-2.56, 1.55, -2.18, 1.72, W.hair);
}

function levels(board) {
  const x = at(14.35, 0)[0];
  for (const [z, label] of [[0, '±0.00'], [0.6, '+0.60'], [3.9, '+3.90'], [6.9, '+6.90'], [9.9, '+9.90'], [12.9, '+12.90'], [14, '+14.00']]) {
    const y = at(0, z)[1];
    if (z) board.line(at(13.5, 0)[0] + 6, y, x + 66, y, W.hair, z > 7 ? { dash: '9 7' } : {});
    const mark = [[x, y], [x - 6, y - 9], [x + 6, y - 9]];
    if (z !== 0.6) board.stroke(mark, W.light, { close: true, fill: z > 7 ? WHITE : INK });
    board.text(label, x + 11, y - 4 + (z === 0 ? 21 : 0), 15);
  }
}

const CHECKS = ['Soil and depth, before footings', 'Steel, before any concrete', 'Props in, slab kept wet', 'Chajja slope and drip', 'Bath floor tested with water'];

export function draw(board) {
  frame(board, { number: 6, title: 'Construction', scale: '1:75 at A3' });
  ground(board);
  beyond(board);
  hoist(board);
  groundFloor(board);
  for (const half of [FRONT, BACK]) props(board, half);
  for (const half of [FRONT, BACK]) { slab(board, half, 3.9); slab(board, half, 6.9, 'wet'); }
  chajja(board, 6.03, 1, 0);
  board.fill([at(0, 6.03), at(0.23, 6.03), at(0.23, 6.15), at(0, 6.15)], INK);
  secondFloor(board);
  scaffold(board);
  yard(board);
  levels(board);
  const spots = [[5.07, -1.65, 1, 1], [5.07, 9.5, 2, 1], [3.1, 6.62, 3, 1], [-0.6, 6.12, 4, -1], [9.1, 6.72, 5, -1]];
  for (const [y, z, number, face] of spots) flag(board, ...at(y, z), number, { face, mast: { 1: 44, 4: 84 }[number] ?? 58 });
  board.text('Section A-A, second slab curing', 60, 78, 21, { cut: 'bold' });
  const x = 1122;
  board.text('Points to check', x, 124, 21, { cut: 'bold' });
  CHECKS.forEach((label, i) => {
    const y = 160 + i * 36;
    board.fill([[x, y - 14], [x + 26, y - 5], [x, y + 4]], MAGENTA);
    board.text(String(i + 1), x + 4, y, 12.5, { cut: 'bold', color: WHITE });
    board.text(label, x + 36, y + 1, 16.5);
  });
  board.text('road', ...at(-6.4, -0.75), 17, { cut: 'slope' });
  board.text(`plot boundary`, at(-PLOT.front, 0)[0], at(0, -0.95)[1], 15, { anchor: 'middle' });
  board.line(at(-PLOT.front, 0)[0], at(0, 0.05)[1], at(-PLOT.front, 0)[0], at(0, -0.6)[1], W.edge);
}
