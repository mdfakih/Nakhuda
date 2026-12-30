/**
 * Elevations of the two registered projects, drawn from the register's figures: one window for each unit. They count,
 * and are not likenesses. src/forms/blocks.ts makes the same arrangement for the moving site, and a test compares the two.
 */
import { drafter, view } from '../drawings/lib/plan.mjs';
import { palm, person, scooter, tree } from '../drawings/lib/scenery.mjs';
import { BUFF, INK, PALE, SHOAL, W, WHITE } from '../drawings/lib/sheet.mjs';

const FLOOR = 3;
const PLINTH = 0.9;
const FLANK = 1.3;
/** Units of the drawing to a metre. Both projects share it, so that their ground lines and heights agree side by side. */
export const SCALE = 20;
export const HEIGHT = 46;
const BELOW = 1.6;

/** `entrance`: windows on the lowest floor that make way for the door. */
export const ESTATES = {
  'suncity-orion': {
    title: 'Suncity Orion as a count: two wings with one window for each of the 64 homes',
    units: 64, narrow: 48, wide: 84,
    blocks: [{ x: -16.4, floors: 8, bays: 4, bay: 3.6, entrance: 0 }, { x: 2, floors: 8, bays: 4, bay: 3.6, entrance: 0 }],
  },
  'royal-enclave': {
    title: 'Royal Enclave as a count: buildings of 8, 11 and 12 floors with one window for each of the 197 units',
    units: 197, narrow: 84, wide: 84,
    blocks: [{ x: -36.5, floors: 8, bays: 6, bay: 3.25, entrance: 0 }, { x: -12, floors: 11, bays: 6, bay: 3.25, entrance: 0 }, { x: 13, floors: 12, bays: 7, bay: 3.25, entrance: 1 }],
  },
};

/** Which bays have a window, floor by floor from the ground. */
export const windowsOf = ({ floors, bays, entrance }) =>
  Array.from({ length: floors }, (_, floor) =>
    Array.from({ length: bays }, (_, bay) => bay).filter((bay) => !(floor === 0 && entrance && bay === Math.floor(bays / 2))));

export const countWindows = ({ blocks }) => blocks.flatMap(windowsOf).flat().length;

function opening(d, x, z, balcony) {
  const [l, r, sill, head] = [x - 0.8, x + 0.8, z + (balcony ? 0.12 : 0.85), z + 2.2];
  d.box(l, sill, r, head, W.light, { fill: INK });
  d.line(x, sill, x, head, W.light, { color: WHITE });
  d.line(l, head - 0.45, r, head - 0.45, W.light, { color: WHITE });
  // The ledge above, and the shade it throws at 45 degrees.
  d.area([[l - 0.25, head + 0.1], [r + 0.25, head + 0.1], [r + 0.5, head - 0.16], [l, head - 0.16]], SHOAL);
  d.box(l - 0.28, head + 0.08, r + 0.28, head + 0.22, W.light, { fill: WHITE });
  if (!balcony) return d.box(l - 0.12, sill - 0.12, r + 0.12, sill, W.hair, { fill: WHITE });
  d.box(l - 0.42, z + 0.08, r + 0.42, z + 1.05, W.light, { fill: WHITE });
  for (let k = 1; k < 12; k++) d.line(l - 0.42 + k * 0.203, z + 0.08, l - 0.42 + k * 0.203, z + 1.05, W.hair);
  d.box(l - 0.5, z - 0.08, r + 0.5, z + 0.08, W.light, { fill: WHITE });
}

function door(d, x) {
  d.box(x - 0.5, PLINTH, x + 0.5, PLINTH + 2.25, W.edge, { fill: INK });
  d.line(x, PLINTH, x, PLINTH + 2.25, W.hair, { color: WHITE });
  d.box(x - 0.64, PLINTH + 2.32, x + 0.64, PLINTH + 2.46, W.light, { fill: WHITE });
  for (let i = 0; i < 4; i++) d.box(x - 1.3 + i * 0.12, i * 0.225, x + 1.3 - i * 0.12, (i + 1) * 0.225, W.hair, { fill: WHITE });
}

function block(d, { x, floors, bays, bay, entrance }) {
  const [x1, top] = [x + bays * bay, PLINTH + floors * FLOOR];
  const middle = (x + x1) / 2;
  // Stair head and tank behind the parapet.
  d.box(middle - 2.1, top, middle + 2.1, top + 2.9, W.edge, { fill: WHITE });
  d.solid(middle + 1.1, top, middle + 2.05, top + 2.7, SHOAL);
  d.box(middle - 2.35, top + 2.8, middle + 2.35, top + 3, W.light, { fill: WHITE });
  d.box(middle - 1.4, top + 3, middle + 0.3, top + 4.2, W.light, { fill: INK });
  // The flank, in shade, gives the front its depth.
  d.box(x1, 0, x1 + FLANK, top + 0.7, W.edge, { fill: SHOAL });
  for (let f = 1; f < floors; f++) d.line(x1, PLINTH + f * FLOOR, x1 + FLANK, PLINTH + f * FLOOR, W.hair);
  d.box(x, 0, x1, top + 1, W.profile, { fill: WHITE });
  d.box(x - 0.2, top + 0.88, x1 + 0.12, top + 1.05, W.edge, { fill: WHITE });
  d.area([[x, top + 0.86], [x1, top + 0.86], [x1, top + 0.6], [x + 0.26, top + 0.6]], SHOAL);
  d.box(x - 0.12, 0, x1 + 0.12, PLINTH, W.edge, { fill: PALE });
  windowsOf({ floors, bays, entrance }).forEach((row, floor) => {
    const z = PLINTH + floor * FLOOR;
    if (floor) for (const drop of [0, 0.16]) d.line(x, z - drop, x1, z - drop, W.hair);
    for (const i of row) opening(d, x + (i + 0.5) * bay, z, floor > 0 && (i === 0 || i === bays - 1));
  });
  door(d, middle);
}

/** A tone cut by white lines that grow towards the horizon: how engravers let a sky fade. */
function sky(board, width, ground) {
  const [step, rows] = [12, Math.floor((ground - 30) / 12)];
  board.rect(0, 0, width, ground, { fill: BUFF, weight: 0 });
  for (let i = 0; i <= rows; i++) board.line(0, 6 + i * step, width, 6 + i * step, 1.2 + (step - 0.4) * (i / rows) ** 1.25, { color: WHITE, cap: 'butt' });
}

export function drawEstate(board, { blocks, narrow }, metresWide) {
  const [width, height] = [metresWide * SCALE, HEIGHT * SCALE];
  const ground = height - BELOW * SCALE;
  const at = view(width / 2, ground, SCALE, 'plain');
  const d = drafter(board, at);
  sky(board, width, ground);
  const [left, right] = [blocks[0].x, blocks.at(-1).x + blocks.at(-1).bays * blocks.at(-1).bay];
  const far = metresWide / 2;
  if (metresWide > narrow) {
    for (const [x, tall, spread] of [[-37, 8.4, 2.9], [-24.6, 7, 2.4], [25.5, 7.6, 2.6], [37.4, 8.8, 3]]) tree(board, at, x, 0, { height: tall, spread, fill: PALE, leaves: 46 });
    palm(board, at, -30.6, 0, { height: 10.5, lean: 0.8 });
    palm(board, at, 31.5, 0, { height: 9.4, lean: -0.7 });
  }
  // Compound wall, behind the blocks.
  d.box(-far - 1, 0, far + 1, 1.5, W.light, { fill: WHITE });
  d.box(-far - 1, 1.5, far + 1, 1.64, W.hair, { fill: WHITE });
  for (let x = -Math.floor(far / 3) * 3; x < far; x += 3) d.line(x, 0, x, 1.5, W.hair);
  blocks.forEach((b) => block(d, b));
  tree(board, at, left - 3.2, 0, { height: 6.2, spread: 2, fill: PALE, leaves: 40 });
  if (right + 3 < far) tree(board, at, right + 4.1, 0, { height: 6.8, spread: 2.1, fill: PALE, leaves: 40 });
  for (const [a, b] of blocks.slice(1).map((next, i) => [blocks[i].x + blocks[i].bays * blocks[i].bay + FLANK, next.x])) palm(board, at, (a + b) / 2, 0, { height: 7.6, lean: 0.4 });
  person(board, at, left + 3.4, 0, { pose: 'walk', height: 1.72 });
  person(board, at, left + 4.5, 0, { pose: 'walk', height: 1.2 });
  person(board, at, right - 3.6, 0, { pose: 'robe', height: 1.62, face: -1 });
  scooter(board, at, right - 6.6, 0, { face: -1 });
  board.fill([[0, ground], [width, ground], [width, ground + 7], [0, ground + 7]], INK);
  return { width, height };
}
