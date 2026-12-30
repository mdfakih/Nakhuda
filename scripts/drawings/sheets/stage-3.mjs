/** Statutory approval: site plan 1:100 and height diagram 1:200, both at A3. */
import { BUILD, COURT, LEVEL, PLOT } from '../lib/building.mjs';
import { arrow, dimensions, drafter, northArrow, quad, scaleBar, view } from '../lib/plan.mjs';
import { INK, MAGENTA, PALE, SHOAL, W, WHITE, frame } from '../lib/sheet.mjs';

const SCALE = 34.48;
const LINE = 372; // Front boundary on the sheet.
const TOP = 252;

function sitePlan(board) {
  const at = view(LINE + PLOT.front * SCALE, TOP, SCALE);
  const d = drafter(board, at);
  const back = PLOT.depth - PLOT.front;

  // Neighbours and road, kept light.
  for (const [x0, x1] of [[-4, 0], [7.5, 11.5]]) {
    board.hatch([quad(at, x0, 0.4, x1, 12.2)], { angle: -45, gap: 13, w: 0.6 });
    d.box(x0, 0.4, x1, 12.2, W.hair);
  }
  board.label('Neighbouring building', ...at(-2, 6.3), 17, { cut: 'slope', anchor: 'middle' });
  board.label('Neighbouring building', ...at(9.6, 6.3), 17, { cut: 'slope', anchor: 'middle' });
  const kerb = -PLOT.front;
  d.line(-4.2, kerb, 11.7, kerb, W.light);
  d.line(-4.2, kerb - 1.2, 11.7, kerb - 1.2, W.hair);
  d.line(-4.2, kerb - 9, 11.7, kerb - 9, W.light);
  d.line(-4.2, kerb - 4.5, 10.3, kerb - 4.5, W.light, { dash: '26 7 5 7' });
  board.text('Existing road, 9.00 m wide', ...at(3.75, kerb - 5.0), 19, { cut: 'slope', anchor: 'middle', rotate: -90 });
  dimensions(board, [-9, 0], (v) => LINE + v * SCALE, 'h', TOP + 11 * SCALE, { side: 1 });

  // Proposed work is hatched in red on Indian sanction drawings, magenta here.
  const outer = quad(at, 0, 0, BUILD.width, BUILD.depth);
  const court = quad(at, COURT.x0, COURT.y0, COURT.x1, COURT.y1);
  board.hatch([outer, court], { angle: 45, gap: 9, w: 1.3, color: MAGENTA });
  board.stroke(outer, W.profile, { close: true });
  board.stroke(court, W.edge, { close: true, fill: PALE });
  d.line(COURT.x0, COURT.y0, COURT.x1, COURT.y1, W.hair, { dash: '10 4 3 4' });
  d.line(COURT.x1, COURT.y0, COURT.x0, COURT.y1, W.hair, { dash: '10 4 3 4' });
  board.label('Court', ...at(5.95, 6.65), 18, { cut: 'bold', anchor: 'middle', paper: PALE });
  board.label('Proposed building', ...at(1.95, 3.3), 21, { cut: 'bold', anchor: 'middle' });
  board.label('ground and three floors', ...at(2.6, 3.3), 17, { anchor: 'middle' });
  d.path([[0, 0], [0, -LEVEL.chajja], [7.5, -LEVEL.chajja], [7.5, 0]], W.light, { dash: '8 5' });

  // Services in the two open margins.
  d.box(0.35, -2.7, 2.15, -1.3, W.light, { dash: '6 4', color: INK });
  board.text('tank', ...at(1.68, -2.0), 15, { anchor: 'middle' });
  board.text('scooters', ...at(4.8, -1.88), 13.5, { anchor: 'middle' });
  d.circle(6.75, 14.25, 0.36, { weight: W.light });
  d.circle(6.75, 14.25, 0.2, { weight: W.hair });
  for (const [x0, y0, y1] of [[5.0, -2.75, -1.45], [5.55, -2.75, -1.45], [6.1, -2.75, -1.45]]) d.rounded(x0, y0, x0 + 0.38, y1, 0.14, W.hair);
  d.path([[6.95, 13.5], [7.3, 13.5], [7.3, -4.1]], W.edge, { color: MAGENTA, dash: '2 6', cap: 'round' });
  d.path([[0.95, 0], [0.95, -4.1]], W.edge, { color: SHOAL, dash: '2 6', cap: 'round' });

  // The plot line is the heaviest line on the sheet.
  board.stroke(quad(at, 0, -PLOT.front, PLOT.width, back), 5, { close: true });

  const right = LINE + PLOT.depth * SCALE;
  dimensions(board, [0, 3, 16.5, 18], (v) => LINE + v * SCALE, 'h', TOP - 4.35 * SCALE, { from: TOP - 5, side: -1 });
  dimensions(board, [0, 18], (v) => LINE + v * SCALE, 'h', TOP - 5.4 * SCALE, { side: -1 });
  dimensions(board, [0, 7.5], (v) => TOP + v * SCALE, 'v', right + 30, { from: right + 5, side: 1 });
}

function heights(board) {
  const scale = SCALE / 2;
  const at = view(LINE + PLOT.front * scale, 962, scale, 'plain');
  const d = drafter(board, at);
  board.line(LINE - 70, 962, at(16.3, 0)[0], 962, W.profile);
  d.box(0, 0, 13.5, LEVEL.terrace, W.edge);
  board.hatch([quad(at, 0, 0, 13.5, LEVEL.terrace)], { angle: 45, gap: 9, w: 1.1, color: MAGENTA });
  d.box(0, LEVEL.terrace, 13.5, LEVEL.parapet, W.edge, { fill: WHITE });
  d.box(5.05, LEVEL.terrace, 9.75, 15.3, W.edge, { fill: WHITE });
  for (const z of LEVEL.floors) d.line(0, z, 13.5, z, W.light);
  for (const y of [-3, 15]) d.line(y, -0.6, y, 15.3, W.light, { dash: '8 5' });
  const x = at(16.6, 0)[0];
  for (const [z, label] of [[0, '±0.00'], [LEVEL.plinth, '+0.60'], [LEVEL.terrace, '+12.90'], [LEVEL.parapet, '+14.00']]) {
    const y = at(0, z)[1];
    board.line(at(13.5, 0)[0] + 4, y, x + 6, y, 0.6);
    board.text(label, x + 12, y + (z === 0.6 ? 0 : z === 0 ? 11 : 5), 15);
  }
  board.text('Heights', 92, 742, 21, { cut: 'bold' });
  board.text('side and street front, 1:200', 92, 765, 16);
  streetFront(board, view(822, 962, scale, 'plain'));
}

function streetFront(board, at) {
  const d = drafter(board, at);
  board.line(at(-3, 0)[0], 962, at(10.4, 0)[0], 962, W.profile);
  d.box(0, 0, 7.5, LEVEL.parapet, W.edge);
  d.box(0.1, LEVEL.parapet, 2.75, 15.3, W.edge);
  d.box(0.3, 0.6, 1.4, 2.9, W.light);
  d.box(1.65, 0.6, 4.1, 3.0, W.light);
  d.box(4.35, 0.6, 7.25, 3.0, W.light);
  for (const z of LEVEL.floors.slice(1)) {
    d.line(0, z, 7.5, z, W.hair);
    d.box(0.9, z + 0.6, 3.6, z + 2.1, W.light);
    d.box(5.1, z + 0.9, 6.6, z + 2.1, W.light);
    d.box(0, z + 2.13, 7.5, z + 2.25, W.light, { fill: INK });
  }
}

function tables(board, block) {
  const x = 1050;
  const width = block.w - 22;
  const rows = ['Plot area', 'Ground coverage', 'Built-up area', 'Floor space index', 'Front margin', 'Side margins', 'Rear margin', 'Height', 'Parking'];
  const top = 64;
  const row = 38;
  board.text('Area statement', x, top + 16, 21, { cut: 'bold' });
  board.rect(x, top + 32, width, row * (rows.length + 1), { weight: W.edge });
  board.fill([[x, top + 32], [x + width, top + 32], [x + width, top + 32 + row], [x, top + 32 + row]], INK);
  ['Item', 'Allowed', 'Proposed'].forEach((head, i) => board.text(head, x + [12, 184, 264][i], top + 57, 16, { cut: 'bold', color: WHITE }));
  rows.forEach((label, i) => {
    const y = top + 32 + row * (i + 1);
    board.line(x, y, x + width, y, W.hair);
    board.text(label, x + 12, y + 25, 16);
  });
  for (const dx of [172, 254]) board.line(x + dx, top + 32 + row, x + dx, top + 32 + row * (rows.length + 1), W.hair);

  const y = 520;
  board.text('Key', x, y, 21, { cut: 'bold' });
  const keys = [
    ['Plot boundary', (kx, ky) => board.line(kx, ky, kx + 46, ky, 5, { cap: 'butt' })],
    ['Proposed work', (kx, ky) => { const r = [[kx, ky - 9], [kx + 46, ky - 9], [kx + 46, ky + 9], [kx, ky + 9]]; board.hatch([r], { gap: 7, w: 1.3, color: MAGENTA }); board.stroke(r, W.light, { close: true }); }],
    ['Drainage', (kx, ky) => board.line(kx, ky, kx + 46, ky, W.edge, { color: MAGENTA, dash: '2 6', cap: 'round' })],
    ['Water supply', (kx, ky) => board.line(kx, ky, kx + 46, ky, W.edge, { color: SHOAL, dash: '2 6', cap: 'round' })],
    ['Chajja over', (kx, ky) => board.line(kx, ky, kx + 46, ky, W.light, { dash: '8 5' })],
    ['Recharge pit', (kx, ky) => board.circle(kx + 23, ky, 11, { weight: W.light }).circle(kx + 23, ky, 6, { weight: W.hair })],
  ];
  keys.forEach(([label, sample], i) => {
    const [kx, ky] = [x + (i % 2) * 176, y + 30 + Math.floor(i / 2) * 32];
    sample(kx, ky);
    board.text(label, kx + 58, ky + 6, 16);
  });
  board.rect(x, 660, width, 220, { weight: W.edge });
  board.text('For sanction', x + 16, 692, 21, { cut: 'bold' });
  board.text('Left blank for the planning authority', x + 16, 716, 16, { cut: 'slope' });
}

export function draw(board) {
  const block = frame(board, { number: 3, title: 'Drawings for approval', scale: '1:100 at A3' });
  sitePlan(board);
  heights(board);
  tables(board, block);
  northArrow(board, 98, 912);
  scaleBar(board, 152, 938, SCALE, [0, 1, 2, 3]);
  arrow(board, [[LINE - 70, TOP + 3.75 * SCALE], [LINE + 30, TOP + 3.75 * SCALE]], W.profile, { size: 14 });
  board.text('Entry', LINE - 50, TOP + 3.75 * SCALE - 12, 16, { anchor: 'end' });
}
