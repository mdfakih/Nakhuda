/**
 * The street on the cover: an imaginary one, put together from kinds of building that stand in Bhiwandi. Loom sheds with
 * saw-tooth roofs, tiled houses with verandas, an arcaded godown, flats, and one building still in its scaffold.
 */
import { streetFront } from '../drawings/lib/front.mjs';
import { drafter, view } from '../drawings/lib/plan.mjs';
import { palm, person, scooter, tree } from '../drawings/lib/scenery.mjs';
import { INK, PALE, SHOAL, W, WHITE } from '../drawings/lib/sheet.mjs';

export const SCALE = 22;
const TOP = 19.4;
const BELOW = 0.5;
export const LENGTH = 124;

const steps = (count) => Array.from({ length: count }, (_, i) => i);

function shutters(d, x, z, w, h, { open = false } = {}) {
  d.box(x, z, x + w, z + h, W.light, { fill: open ? INK : WHITE });
  d.line(x + w / 2, z, x + w / 2, z + h, W.light, { color: open ? WHITE : INK });
  if (!open) for (let y = z + 0.16; y < z + h - 0.06; y += 0.17) d.line(x + 0.06, y, x + w - 0.06, y, 0.6);
}

function tiles(d, [x0, x1, eave], [r0, r1, ridge], courses) {
  d.path([[x0, eave], [r0, ridge], [r1, ridge], [x1, eave]], W.edge, { close: true, fill: PALE });
  for (let i = 1; i < courses; i++) {
    const k = i / courses;
    d.line(x0 + (r0 - x0) * k, eave + (ridge - eave) * k, x1 + (r1 - x1) * k, eave + (ridge - eave) * k, W.hair);
  }
}

function loomShed(d, x0, bays, step = 3.3) {
  const roof = steps(bays).flatMap((i) => [[x0 + i * step, 6.2], [x0 + (i + 1) * step, 4]]);
  const x1 = x0 + bays * step;
  d.path([[x0, 0], ...roof, [x1, 0]], W.edge, { close: true, fill: WHITE });
  for (const i of steps(bays)) {
    const a = x0 + i * step;
    for (let k = 1; k < 7; k++) d.line(a, 4 + k * 0.31, a + (1 - k * 0.141) * step, 4 + k * 0.31, W.hair);
    d.line(a, 4, a + step, 4, W.light);
    if (i === 1) { d.box(a + 0.5, 0, a + 2.5, 2.8, W.light, { fill: INK }); continue; }
    d.box(a + 0.6, 1.3, a + 2.6, 2.9, W.light, { fill: WHITE });
    for (let k = 1; k < 5; k++) d.line(a + 0.6 + k * 0.4, 1.3, a + 0.6 + k * 0.4, 2.9, W.hair);
    d.line(a + 0.6, 2.1, a + 2.6, 2.1, W.hair);
  }
}

function oldHouse(d, x0) {
  const x1 = x0 + 9;
  d.box(x0 + 0.4, 0, x1 - 0.4, 6.5, W.edge, { fill: WHITE });
  tiles(d, [x0 - 0.4, x1 + 0.4, 6.4], [x0 + 2.2, x1 - 2.2, 9.1], 9);
  for (const i of steps(4)) shutters(d, x0 + 1 + i * 1.95, 4, 1.15, 1.75, { open: i === 2 });
  tiles(d, [x0 - 0.3, x1 + 0.3, 2.95], [x0 + 0.4, x1 - 0.4, 3.6], 3);
  shutters(d, x0 + 1.35, 1.2, 1.1, 1.4);
  d.box(x0 + 3.85, 0.45, x0 + 5.15, 2.75, W.light, { fill: INK });
  shutters(d, x0 + 6.5, 1.2, 1.1, 1.4);
  for (const i of steps(6)) d.box(x0 + 0.2 + i * 1.69, 0.45, x0 + 0.36 + i * 1.69, 2.95, W.light, { fill: WHITE });
  d.box(x0, 0, x1, 0.45, W.light, { fill: WHITE });
}

/** Timber balcony on brackets, the whole width of the upper floor. */
function balconyHouse(d, x0) {
  const x1 = x0 + 8;
  d.box(x0, 0, x1, 9.6, W.edge, { fill: WHITE });
  tiles(d, [x0 - 0.5, x1 + 0.5, 9.5], [x0 + 1.2, x1 - 1.2, 11.5], 7);
  for (const z of [3.6, 6.7]) {
    for (const i of steps(4)) shutters(d, x0 + 0.55 + i * 1.88, z + 0.1, 1.2, 2.15, { open: (i + (z > 5)) % 3 === 1 });
    d.box(x0 - 0.25, z - 0.18, x1 + 0.25, z, W.light, { fill: WHITE });
    d.box(x0 - 0.25, z + 0.95, x1 + 0.25, z + 1.06, W.light, { fill: WHITE });
    for (let x = x0 - 0.1; x < x1 + 0.2; x += 0.26) d.line(x, z, x, z + 0.95, W.hair);
    for (const i of steps(5)) {
      const x = x0 + i * 2;
      d.line(x, z, x, z + 2.72, W.edge);
      d.path([[x - 0.32, z + 2.72], [x, z + 2.3], [x + 0.32, z + 2.72]], W.light);
    }
  }
  for (const i of steps(3)) {
    const a = x0 + 0.5 + i * 2.5;
    d.box(a, 0.3, a + 2, 2.8, W.light, { fill: i === 1 ? INK : WHITE });
    if (i !== 1) for (let z = 0.5; z < 2.75; z += 0.2) d.line(a, z, a + 2, z, 0.6);
  }
  d.box(x0 - 0.1, 0, x1 + 0.1, 0.3, W.light, { fill: WHITE });
}

/** Stone godown with round arches. */
function godown(d, x0) {
  const [x1, bays, step] = [x0 + 13, 5, 2.5];
  d.box(x0, 0, x1, 7.4, W.edge, { fill: WHITE });
  d.path([[x0 + 3.6, 8.1], [x0 + 6.5, 9.7], [x0 + 9.4, 8.1]], W.edge, { close: true, fill: WHITE });
  d.circle(x0 + 6.5, 8.72, 0.36, { weight: W.light });
  d.box(x0 - 0.25, 7.4, x1 + 0.25, 7.75, W.light, { fill: WHITE });
  d.box(x0 - 0.1, 7.75, x1 + 0.1, 8.1, W.light, { fill: WHITE });
  for (const i of steps(bays)) {
    const c = x0 + 1.5 + i * step;
    const arch = (r, z0, spring) => [[c - r, z0], ...steps(13).map((k) => [c - r * Math.cos((k * Math.PI) / 12), spring + r * Math.sin((k * Math.PI) / 12)]), [c + r, z0]];
    d.path(arch(0.98, 0.3, 2.75), W.light, { fill: WHITE });
    d.path(arch(0.76, 0.3, 2.75), W.light, { close: true, fill: i === 2 ? INK : SHOAL });
    d.path(arch(0.6, 4.75, 5.95), W.light, { close: true, fill: i % 2 ? INK : WHITE });
    d.box(c - 0.8, 4.6, c + 0.8, 4.75, W.hair, { fill: WHITE });
  }
  d.line(x0, 4.2, x1, 4.2, W.light);
  d.line(x0, 4.35, x1, 4.35, W.hair);
  // Corner stones, long and short.
  for (const i of steps(12)) for (const [a, way] of [[x0, 1], [x1, -1]]) d.box(a, 0.3 + i * 0.59, a + way * (i % 2 ? 0.4 : 0.62), 0.3 + (i + 1) * 0.59, W.hair, { fill: WHITE });
  d.box(x0 - 0.15, 0, x1 + 0.15, 0.3, W.light, { fill: WHITE });
}

function flats(d, x0, floors) {
  const [x1, top] = [x0 + 12.4, 0.5 + floors * 3];
  d.box(x0 + 4.6, top, x0 + 7.8, top + 2.4, W.light, { fill: WHITE });
  d.box(x0 + 5.1, top + 2.4, x0 + 6.6, top + 3.3, W.light, { fill: INK });
  d.box(x0, 0, x1, top + 0.9, W.edge, { fill: WHITE });
  d.box(x0 - 0.15, top + 0.8, x1 + 0.15, top + 0.95, W.light, { fill: WHITE });
  for (const f of steps(floors)) {
    const z = 0.5 + f * 3;
    if (f) d.line(x0, z, x1, z, W.hair);
    [1.9, 5.05, 7.35, 10.5].forEach((c, i) => {
      const outer = i === 0 || i === 3;
      const w = outer ? 0.95 : 0.6;
      const lit = (f * 3 + i * 5) % 4 === 1;
      d.box(x0 + c - w, z + (outer && f ? 0.1 : 0.9), x0 + c + w, z + 2.2, W.light, { fill: lit ? INK : WHITE });
      d.line(x0 + c, z + 0.9, x0 + c, z + 2.2, W.hair, { color: lit ? WHITE : INK });
      d.box(x0 + c - w - 0.2, z + 2.28, x0 + c + w + 0.2, z + 2.4, W.hair, { fill: WHITE });
      if (!outer || !f) return;
      d.box(x0 + c - 1.35, z, x0 + c + 1.35, z + 1, W.light, { fill: WHITE });
      for (let x = -1.15; x < 1.3; x += 0.22) d.line(x0 + c + x, z, x0 + c + x, z + 1, W.hair);
    });
  }
}

/** Frame and slabs stand, walls have reached the second floor, bamboo all round. */
function site(d, x0) {
  const [bays, step, floors] = [3, 3.4, 4];
  const x1 = x0 + bays * step;
  for (const f of steps(floors)) {
    for (const i of steps(bays + 1)) d.box(x0 + i * step - 0.17, f * 3.1, x0 + i * step + 0.17, (f + 1) * 3.1 - 0.3, W.light, { fill: WHITE });
    d.box(x0 - 0.5, (f + 1) * 3.1 - 0.3, x1 + 0.5, (f + 1) * 3.1, W.light, { fill: WHITE });
    if (f > 1) continue;
    for (const i of steps(bays)) {
      if (f === 1 && i === 2) continue;
      d.box(x0 + i * step + 0.17, f * 3.1, x0 + (i + 1) * step - 0.17, (f + 1) * 3.1 - 0.3, W.hair, { fill: PALE });
      d.box(x0 + i * step + 1, f * 3.1 + 0.9, x0 + i * step + 2.4, f * 3.1 + 2.2, W.light, { fill: i ? WHITE : INK });
    }
  }
  for (const i of steps(bays + 1)) for (const k of [-0.09, 0, 0.09]) d.line(x0 + i * step + k, floors * 3.1, x0 + i * step + k, floors * 3.1 + 1.3, W.hair);
  for (let x = x0 - 1.1; x < x1 + 1.3; x += 2.08) d.line(x, 0, x + 0.12, floors * 3.1 + 1.6, W.edge);
  for (let z = 1.9; z < 14; z += 1.9) d.line(x0 - 1.5, z, x1 + 1.5, z + 0.1, W.light);
}

function tankOnLegs(d, x) {
  for (const leg of [-1.7, -0.6, 0.6, 1.7]) d.line(x + leg, 0, x + leg * 0.82, 12, W.edge);
  for (const z of [3, 6, 9]) d.line(x - 1.7 + z * 0.026, z, x + 1.7 - z * 0.026, z, W.light);
  d.path([[x - 2.3, 12.4], [x - 1.4, 11.7], [x + 1.4, 11.7], [x + 2.3, 12.4]], W.light, { close: true, fill: WHITE });
  d.box(x - 2.3, 12.4, x + 2.3, 15.1, W.edge, { fill: WHITE });
  d.path([[x - 2.5, 15.1], [x, 16.3], [x + 2.5, 15.1]], W.light, { close: true, fill: WHITE });
  for (const z of [13.1, 14.4]) d.line(x - 2.3, z, x + 2.3, z, W.hair);
}

function rickshaw(board, at, x) {
  const d = drafter(board, at);
  const to = (points) => points.map(([a, b]) => [x + a, b]);
  d.path(to([[-1.25, 0.4], [-1.25, 1.55], [-0.95, 1.85], [0.55, 1.85], [0.95, 1.2], [1.25, 0.8], [1.25, 0.4]]), W.light, { close: true, fill: WHITE });
  d.path(to([[-0.85, 0.95], [-0.85, 1.6], [0.45, 1.6], [0.75, 0.95]]), W.light, { close: true, fill: INK });
  d.line(x - 1.25, 0.95, x + 1.15, 0.95, W.light);
  for (const w of [-0.8, 0.9]) {
    d.circle(x + w, 0.26, 0.26, { fill: INK, weight: 0 });
    d.circle(x + w, 0.26, 0.1, { fill: WHITE, weight: 0 });
  }
}

/** Lays the whole street. `from` and `metres` cut a piece of it: phones get a shorter one at a larger size. */
export function drawStreet(board, from = 0, metres = LENGTH) {
  const ground = TOP * SCALE;
  const at = view(-from * SCALE, ground, SCALE, 'plain');
  const d = drafter(board, at);
  const seen = (x0, x1) => x1 > from - 1 && x0 < from + metres + 1;
  const put = (x0, x1, draw) => { if (seen(x0, x1)) draw(); };

  put(-2, 3, () => tree(board, at, 0.6, 0, { height: 8, spread: 2.7, fill: WHITE, leaves: 40 }));
  put(3, 17, () => loomShed(d, 3.4, 4));
  put(17, 22, () => palm(board, at, 18.4, 0, { height: 10.6, lean: 0.8 }));
  put(20, 30, () => oldHouse(d, 20.4));
  put(30, 44, () => godown(d, 30.6));
  put(43, 49, () => tree(board, at, 46, 0, { height: 7.4, spread: 2.3, fill: WHITE, leaves: 44 }));
  put(48, 57, () => streetFront(board, Object.assign((x, z) => at(48.6 + x, z), { scale: SCALE })));
  put(56, 65, () => balconyHouse(d, 56.4));
  put(65, 80, () => flats(d, 66.4, 5));
  put(78, 83, () => palm(board, at, 80.4, 0, { height: 9.2, lean: -0.7 }));
  put(82, 97, () => site(d, 84));
  put(96, 102, () => tankOnLegs(d, 99.3));
  put(102, 116, () => loomShed(d, 103, 3));
  put(112, 124, () => oldHouse(d, 114));
  put(122, 128, () => tree(board, at, 124.4, 0, { height: 7.6, spread: 2.5, fill: WHITE, leaves: 40 }));

  const people = [[14.6, 'walk', 1], [29.9, 'robe', -1], [37.4, 'stand', 1], [38.3, 'reach', -1], [58.2, 'walk', 1], [64.9, 'robe', 1], [79.1, 'walk', -1], [89.6, 'reach', 1], [101.6, 'walk', -1], [102.5, 'stand', -1]];
  for (const [x, pose, face] of people) put(x - 1, x + 1, () => person(board, at, x, 0, { pose, face }));
  put(44, 46, () => scooter(board, at, 44.4, 0, {}));
  put(111, 114, () => scooter(board, at, 112.4, 0, { face: -1 }));
  put(24, 27, () => rickshaw(board, at, 25));
  put(72, 77, () => rickshaw(board, at, 74.4));

  const width = metres * SCALE;
  board.fill([[0, ground], [width, ground], [width, ground + 5], [0, ground + 5]], INK);
  return { width, height: (TOP + BELOW) * SCALE };
}
