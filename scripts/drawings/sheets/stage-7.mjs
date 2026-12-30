/** Completion: street elevation, 1:75 at A3. Neighbours in light line, the new front in full weight. */
import { streetFront } from '../lib/front.mjs';
import { drafter, scaleBar, view } from '../lib/plan.mjs';
import { palm, person, scooter, tree } from '../lib/scenery.mjs';
import { INK, MAGENTA, PALE, SHOAL, W, WHITE, frame } from '../lib/sheet.mjs';

const SCALE = 45.97;
const GROUND = 862;
const at = view(560, GROUND, SCALE, 'plain');

function oldHouse(board, x0) {
  // Two storeys under a Mangalore tile roof with a deep veranda.
  const d = drafter(board, at);
  const [x1, eave, ridge] = [x0 + 6.4, 5.6, 7.7];
  d.box(x0 + 0.3, 0, x1 - 0.3, eave, W.light, { fill: WHITE });
  d.path([[x0 - 0.35, eave - 0.1], [x0 + 1.5, ridge], [x1 - 1.5, ridge], [x1 + 0.35, eave - 0.1]], W.light, { close: true, fill: PALE });
  for (let i = 1; i < 9; i++) { const k = i / 9; const z = eave - 0.1 + (ridge - eave + 0.1) * k; d.line(x0 - 0.35 + 1.85 * k, z, x1 + 0.35 - 1.85 * k, z, W.hair); }
  for (let i = 0; i < 3; i++) {
    const x = x0 + 0.85 + i * 1.75;
    d.box(x, 3.5, x + 1.05, 4.95, W.light, { fill: i === 1 ? INK : WHITE });
    d.line(x + 0.525, 3.5, x + 0.525, 4.95, W.hair, { color: i === 1 ? WHITE : INK });
    for (let z = 3.65; z < 4.9; z += 0.16) if (i !== 1) d.line(x + 0.05, z, x + 1.0, z, 0.6);
  }
  d.path([[x0 - 0.1, 2.75], [x0 + 0.35, 3.15], [x1 - 0.35, 3.15], [x1 + 0.1, 2.75]], W.light, { close: true, fill: PALE });
  for (let x = x0 + 0.3; x <= x1 - 0.2; x += 1.42) d.box(x, 0.3, x + 0.12, 2.75, W.light, { fill: WHITE });
  d.box(x0 + 2.55, 0.3, x0 + 3.6, 2.4, W.light, { fill: INK });
  d.box(x0 + 0.1, 0, x1 - 0.1, 0.3, W.light, { fill: WHITE });
}

function flats(board, x0) {
  const d = drafter(board, at);
  const w = 5.2;
  d.box(x0, 0, x0 + w, 10.3, W.light, { fill: WHITE });
  d.box(x0 - 0.1, 10.3, x0 + w, 10.45, W.light, { fill: WHITE });
  for (const z of [0.4, 3.6, 6.8]) {
    for (const x of [x0 + 0.6, x0 + 3.1]) {
      d.box(x, z + 0.9, x + 1.4, z + 2.2, W.light, { fill: z === 3.6 && x < x0 + 1 ? INK : WHITE });
      d.line(x + 0.7, z + 0.9, x + 0.7, z + 2.2, W.hair, { color: z === 3.6 && x < x0 + 1 ? WHITE : INK });
      d.box(x - 0.12, z + 2.28, x + 1.52, z + 2.36, W.hair, { fill: PALE });
    }
    d.line(x0, z + 3.05, x0 + w, z + 3.05, W.hair);
  }
}

function loomShed(board, x0, bays, step) {
  // The saw-tooth north lights of a weaving shed.
  const d = drafter(board, at);
  const width = bays * step;
  const points = [[x0, 0], [x0, 3.4]];
  for (let i = 0; i < bays; i++) points.push([x0 + i * step, 5.0], [x0 + (i + 1) * step, 3.4]);
  points.push([x0 + width, 0]);
  d.path(points, W.light, { close: true, fill: WHITE });
  for (let i = 0; i < bays; i++) for (let k = 1; k < 5; k++) d.line(x0 + i * step + 0.001, 3.4 + k * 0.32, x0 + i * step + (1 - k * 0.2) * step, 3.4 + k * 0.32, W.hair);
  for (let i = 0; i < bays; i++) d.box(x0 + 0.45 + i * step, 1.1, x0 + 0.45 + i * step + step * 0.55, 2.5, W.hair, { fill: i === 1 ? INK : WHITE });
}

function kite(board) {
  // A child on the terrace flies the only bright thing in the sky.
  person(board, at, 4.2, 13.3, { pose: 'reach', height: 1.36 });
  const hand = at(4.62, 14.49);
  const [kx, ky] = [1062, 118];
  board.curve(`M${hand[0].toFixed(1)} ${hand[1].toFixed(1)}Q${kx - 130} ${ky + 62} ${kx} ${ky}`, W.hair);
  board.fill([[kx, ky - 30], [kx + 26, ky - 4], [kx + 2, ky + 26], [kx - 24, ky + 2]], MAGENTA);
  board.line(kx, ky - 30, kx + 2, ky + 26, W.light, { color: WHITE });
  board.curve(`M${kx - 24} ${ky + 2}Q${kx} ${ky - 18} ${kx + 26} ${ky - 4}`, W.light, { color: WHITE });
  board.curve(`M${kx + 2} ${ky + 26}q10 16 -2 28q-10 12 2 24`, W.edge, { color: MAGENTA });
}

export function draw(board) {
  board.rect(46, 46, 1356, GROUND - 46, { fill: PALE, weight: 0 });
  board.circle(212, 196, 62, { fill: WHITE, weight: 0 });
  frame(board, { number: 7, title: 'Completion', scale: '1:75 at A3' });
  loomShed(board, 13.66, 3, 1.55);
  oldHouse(board, 7.75);
  flats(board, -5.4);
  loomShed(board, -11.18, 3, 1.8);
  tree(board, at, -6.6, 0, { height: 6.4, spread: 1.75, fill: WHITE, leaves: 44 });
  kite(board);
  streetFront(board, at);
  palm(board, at, 16.7, 0, { height: 8.2, lean: -0.5 });
  tree(board, at, 11.9, 0, { height: 5.6, spread: 1.55, fill: WHITE, leaves: 40 });

  board.fill([[46, GROUND], [1402, GROUND], [1402, GROUND + 11], [46, GROUND + 11]], INK);
  person(board, at, -10.35, 0, { pose: 'walk', height: 1.72 });
  person(board, at, -9.5, 0, { pose: 'walk', height: 1.16 });
  person(board, at, -3.9, 0, { pose: 'robe', height: 1.62, face: -1 });
  person(board, at, 8.6, 0, { pose: 'stand', height: 1.74, face: -1 });
  person(board, at, 9.35, 0, { pose: 'reach', height: 1.66, face: -1 });
  person(board, at, 13.9, 0, { pose: 'walk', height: 1.7, face: -1 });
  scooter(board, at, -1.55, 0, { face: 1 });
  scooter(board, at, 15.2, 0, { face: -1 });

  board.text('Street front', 60, 922, 21, { cut: 'bold' });
  scaleBar(board, 60, 962, SCALE, [0, 1, 2, 3, 5]);
  board.text('The shop below, one home on each floor above, and the court out of sight in the middle.', 360, 970, 16.5);
}
