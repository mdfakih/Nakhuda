/** The street front of the building, in metres from its lower left corner. Shared by the elevation and small views. */
import { LEVEL } from './building.mjs';
import { drafter } from './plan.mjs';
import { person } from './scenery.mjs';
import { BUFF, INK, PALE, SHOAL, W, WHITE } from './sheet.mjs';

const DROP = LEVEL.chajja; // the sun stands at 45 degrees, so a shadow is as long as the ledge is deep

function louvres(d, x0, x1, z0, z1) {
  d.box(x0, z0, x1, z1, W.light, { fill: WHITE });
  for (let z = z0 + 0.12; z < z1 - 0.06; z += 0.1) d.line(x0 + 0.05, z, x1 - 0.05, z, W.hair);
}

function pane(d, x0, x1, z0, z1, fill) {
  d.box(x0, z0, x1, z1, W.light, { fill });
}

function plants(board, at, x0, x1, z, random) {
  const s = at.scale;
  for (let x = x0; x <= x1; x += 0.085) {
    const [px, py] = at(x, z);
    const h = s * (0.12 + random() * 0.24);
    const lean = (random() - 0.5) * s * 0.18;
    board.curve(`M${px.toFixed(1)} ${py.toFixed(1)}q${(lean * 0.2).toFixed(1)} ${(-h * 0.6).toFixed(1)} ${lean.toFixed(1)} ${(-h).toFixed(1)}`, W.light);
  }
}

function storey(board, at, z, index) {
  const d = drafter(board, at);
  const [soffit, sillA, sillB, head] = [z + 2.13, z + 0.6, z + 0.9, z + 2.1];
  const lit = [true, false, true][index];
  // Living room window, two shutters slid aside. Bedroom window on the right.
  const shutters = [[0, 3], [1, 2], [0, 1]][index];
  for (let i = 0; i < 4; i++) {
    const x = 0.9 + i * 0.675;
    if (shutters.includes(i)) louvres(d, x, x + 0.675, sillA, head);
    else pane(d, x, x + 0.675, sillA, head, lit ? BUFF : INK);
  }
  for (let i = 0; i < 2; i++) {
    const x = 5.1 + i * 0.75;
    if (i === index % 2) louvres(d, x, x + 0.75, sillB, head);
    else pane(d, x, x + 0.75, sillB, head, index === 1 ? BUFF : INK);
  }
  if (index === 2) person(board, at, 2.35, z, { pose: 'stand', height: 1.68 });
  d.solid(0.9, z - 0.06, 3.6, sillA, WHITE);
  d.box(0.9, sillA, 3.6, head, W.edge);
  d.box(5.1, sillB, 6.6, head, W.edge);
  // Shade first on the wall, then again light on the openings it crosses.
  const wall = [[0.23, 0.9], [3.6, 5.1], [6.6, 7.27]];
  for (const [a, b] of wall) {
    const edge = Math.max(0, 0.23 + DROP - a);
    if (edge > 0) d.area([[a, soffit], [b, soffit], [b, soffit - Math.min(DROP, b - 0.23)], [a, soffit - (a - 0.23)]].filter(Boolean), SHOAL);
    else d.area([[a, soffit], [b, soffit], [b, soffit - DROP], [a, soffit - DROP]], SHOAL);
  }
  // Planter below the living room window.
  plants(board, at, 1.0, 3.5, sillA, board.random);
  d.box(0.85, sillA - 0.36, 3.65, sillA, W.edge, { fill: WHITE });
  d.area([[0.98, sillA - 0.36], [3.65, sillA - 0.36], [3.79, sillA - 0.5], [1.12, sillA - 0.5]], SHOAL);
  d.box(5.04, sillB - 0.07, 6.66, sillB, W.light, { fill: WHITE });
  // Chajja, full width: the strongest horizontal on the front.
  d.box(0, soffit, 7.5, z + 2.25, W.profile, { fill: WHITE });
  for (const g of [z + 0.02, z + 2.62]) d.line(0.23, g, 7.27, g, W.hair);
}

function shop(board, at) {
  const d = drafter(board, at);
  const [floor, head] = [0.6, 3.0];
  d.box(0.3, floor, 1.4, 2.7, W.edge, { fill: INK });
  d.box(0.3, 2.42, 1.4, 2.7, W.light, { fill: BUFF });
  d.box(0.38, 0.68, 1.32, 2.36, W.hair, { color: PALE });
  for (const [a, b] of [[1.65, 4.1], [4.35, 7.25]]) {
    d.box(a, floor, b, head, W.edge, { fill: BUFF });
    // Shelves with rolled cloth.
    for (const z of [1.55, 2.05, 2.5]) {
      d.line(a + 0.12, z, b - 0.12, z, W.light);
      for (let x = a + 0.2; x < b - 0.24; x += 0.21) {
        if (board.random() < 0.16) continue;
        const h = 0.24 + board.random() * 0.12;
        d.box(x, z, x + 0.16, z + h, 0.7, { fill: [WHITE, SHOAL, PALE, INK][Math.floor(board.random() * 4)] });
      }
    }
    d.box(a, head - 0.02, b, head + 0.02, W.light, { fill: INK });
  }
  d.box(4.75, floor, 6.55, 1.5, W.light, { fill: WHITE });
  d.line(4.7, 1.5, 6.6, 1.5, W.profile);
  person(board, at, 5.6, floor + 0.05, { pose: 'reach', face: -1, height: 1.7 });
  d.box(4.75, floor, 6.55, 1.48, W.light, { fill: WHITE });
  person(board, at, 3.0, floor, { pose: 'robe', height: 1.62 });
  for (const x of [0, 1.42, 4.12, 7.27]) d.box(x, floor, x + 0.23, 3.45, W.edge, { fill: WHITE });
  // The lit shop outshines the shade, so only the piers and the stair door carry it.
  for (const x of [1.42, 4.12, 7.27]) d.solid(x + 0.02, 2.05, x + 0.21, 3.05, SHOAL);
  for (const [a, b] of [[1.65, 4.12], [4.35, 7.27]]) {
    d.area([[a, 3.05], [b, 3.05], [b, 2.72], [a, 2.72]], INK);
  }
  d.solid(0.25, 2.72, 1.42, 3.05, SHOAL);
  d.box(0, 3.05, 7.5, 3.2, W.profile, { fill: WHITE });
  d.line(0.23, 3.55, 7.27, 3.55, W.hair);
  // Four risers up to the plinth: the shop floor stays above street water.
  for (let i = 0; i < 4; i++) d.box(0, i * 0.15, 7.5, (i + 1) * 0.15, W.light, { fill: WHITE });
}

function roof(board, at) {
  const d = drafter(board, at);
  d.box(0.1, LEVEL.terrace, 2.75, 15.3, W.edge, { fill: WHITE });
  d.area([[2.0, LEVEL.terrace], [2.75, LEVEL.terrace], [2.75, 15.2], [2.0, 15.2]], SHOAL);
  d.box(0, 15.2, 2.9, 15.32, W.edge, { fill: WHITE });
  d.rounded(0.55, 15.32, 1.75, 16.45, 0.12, W.edge, { fill: INK });
  for (const z of [15.6, 15.88, 16.16]) d.line(0.6, z, 1.7, z, W.hair, { color: WHITE });
  // Panels face south on the terrace.
  d.path([[5.2, 14.0], [5.5, 14.7], [7.2, 14.7], [6.9, 14.0]], W.edge, { close: true, fill: INK });
  for (const k of [0.33, 0.66]) d.line(5.2 + k * 1.7, 14.0, 5.5 + k * 1.7, 14.7, W.hair, { color: WHITE });
  plants(board, at, 2.98, 3.7, 14.0, board.random);
}

export function streetFront(board, at) {
  const d = drafter(board, at);
  roof(board, at);
  d.box(0, 0, 7.5, LEVEL.parapet, W.profile, { fill: WHITE });
  shop(board, at);
  LEVEL.floors.slice(1).forEach((z, i) => storey(board, at, z, i));
  d.line(0.23, 13.0, 7.27, 13.0, W.hair);
  d.box(-0.05, 13.88, 7.55, 14.0, W.edge, { fill: WHITE });
  d.line(0.23, 3.6, 0.23, 13.88, W.hair);
  d.line(7.27, 3.6, 7.27, 13.88, W.hair);
  d.box(0, 0, 7.5, LEVEL.parapet, W.cut);
}
