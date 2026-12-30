/** Appointing a contractor: one floor taken apart by trade, three offers read against it. */
import { box, axon, drawBox, sortBoxes } from '../lib/axon.mjs';
import { BUILD, COURT, GRID, WALLS, columns, solids } from '../lib/building.mjs';
import { INK, MAGENTA, PALE, SHOAL, W, WHITE, frame } from '../lib/sheet.mjs';

const SCALE = 22;
const LEFT = 236;
const [D, B] = [BUILD.depth, BUILD.width];
const outline = (z) => [[[0, 0, z], [B, 0, z], [B, D, z], [0, D, z]], [[COURT.x0, COURT.y0, z], [COURT.x1, COURT.y0, z], [COURT.x1, COURT.y1, z], [COURT.x0, COURT.y1, z]]];

function plateFace(board, at, z0, z1, { top, side, front }) {
  // One clean plate: faces first, then its top with the court left open.
  const face = (points, fill) => board.stroke(points.map((p) => at(...p)), W.edge, { close: true, fill });
  face([[0, 0, z0], [B, 0, z0], [B, 0, z1], [0, 0, z1]], front);
  face([[B, 0, z0], [B, D, z0], [B, D, z1], [B, 0, z1]], side);
  const [outer, court] = outline(z1).map((r) => r.map((p) => at(...p)));
  board.stroke(outer, W.edge, { close: true, fill: top });
  board.stroke(court, W.edge, { close: true, fill: WHITE });
  const inner = [[COURT.x0, COURT.y0, z1], [COURT.x0, COURT.y1, z1], [COURT.x0, COURT.y1, z0], [COURT.x0, COURT.y0, z0]].map((p) => at(...p));
  board.stroke(inner, W.light, { close: true, fill: side });
}

const layers = {
  frame(board, base) {
    const at = axon(LEFT, base, SCALE, B);
    plateFace(board, at, 0, 0.18, { top: WHITE, side: PALE, front: WHITE });
    const posts = columns().map(([x0, y0, x1, y1]) => box(x0, y0, 0.18, x1, y1, 2.3, { top: INK, front: WHITE, side: INK }));
    const [xs, ys] = [GRID.x.map(([, x]) => x), GRID.y.map(([, y]) => y)];
    const beam = { top: WHITE, front: WHITE, side: PALE };
    const across = ys.flatMap((y) => xs.slice(1).map((x, i) => box(xs[i] + 0.115, y - 0.115, 2.3, x - 0.115, y + 0.115, 2.7, beam)));
    const along = xs.flatMap((x) => ys.slice(1).map((y, i) => box(x - 0.115, ys[i] + 0.115, 2.3, x + 0.115, y - 0.115, 2.7, beam)));
    const heads = ys.flatMap((y) => xs.map((x) => box(x - 0.115, y - 0.115, 2.3, x + 0.115, y + 0.115, 2.7, beam)));
    for (const b of [...sortBoxes(posts), ...sortBoxes([...across, ...along, ...heads])]) drawBox(board, at, { ...b, w: W.hair });
  },
  walls(board, base) {
    const at = axon(LEFT, base, SCALE, B);
    const cut = 1.15;
    const boxes = WALLS.flatMap((wall) => {
      const full = solids(wall).map(([x0, y0, x1, y1]) => box(x0, y0, 0, x1, y1, cut, { top: INK, front: WHITE, side: PALE }));
      const low = wall.openings.filter(([, , type]) => type === 'window' || type === 'vent').map(([a, b]) => {
        const [x0, y0, x1, y1] = wall.along === 'x' ? [a, wall.rect[1], b, wall.rect[3]] : [wall.rect[0], a, wall.rect[2], b];
        return box(x0, y0, 0, x1, y1, 0.7, { top: WHITE, front: WHITE, side: PALE });
      });
      return [...full, ...low];
    });
    for (const b of sortBoxes(boxes)) drawBox(board, at, { ...b, w: W.hair });
  },
  openings(board, base) {
    const at = axon(LEFT, base, SCALE, B);
    const boxes = WALLS.flatMap((wall) => wall.openings.filter(([, , type]) => type !== 'gap').map(([a, b, type]) => {
      const mid = wall.along === 'x' ? (wall.rect[1] + wall.rect[3]) / 2 : (wall.rect[0] + wall.rect[2]) / 2;
      const span = wall.along === 'x' ? [a, mid - 0.04, b, mid + 0.04] : [mid - 0.04, a, mid + 0.04, b];
      const [z0, z1] = type === 'door' ? [0, 2.1] : type === 'vent' ? [1.5, 2.1] : [0.8, 2.1];
      const look = type === 'door' ? { front: WHITE, side: WHITE, top: INK } : { front: SHOAL, side: SHOAL, top: INK };
      return box(span[0], span[1], z0, span[2], span[3], z1, look);
    }));
    for (const r of outline(0)) board.stroke(r.map((p) => at(...p)), W.hair, { close: true });
    for (const b of sortBoxes(boxes)) drawBox(board, at, b);
  },
  roof(board, base) {
    const at = axon(LEFT, base, SCALE, B);
    plateFace(board, at, 0, 0.18, { top: PALE, side: SHOAL, front: PALE });
    const falls = [[[3.75, 2.6], [0.4, 0.4]], [[3.75, 2.6], [7.1, 0.4]], [[3.75, 10.8], [0.4, 13.1]], [[3.75, 10.8], [7.1, 13.1]], [[3.75, 2.6], [3.75, 10.8]]];
    for (const [[ax, ay], [bx, by]] of falls) if (bx !== 3.75) board.line(...at(ax, ay, 0.18), ...at(bx, by, 0.18), W.light, { dash: '7 4' });
    for (const [x, y] of [[0.4, 0.4], [7.1, 0.4], [0.4, 13.1], [7.1, 13.1]]) board.circle(...at(x, y, 0.18), 3.4, { fill: WHITE, weight: W.edge });
  },
};

const TRADES = [
  ['Waterproofing', [98, 0, 90], 'roof'],
  ['Doors and windows', [96, 104, 101], 'openings'],
  ['Brickwork and plaster', [102, 95, 99], 'walls'],
  ['Structure', [100, 97, 118], 'frame'],
  ['Plumbing and drainage', [104, 98, 94]],
  ['Electrical', [99, 106, 92]],
  ['Finishes', [101, 97, 62]],
];

export function draw(board) {
  frame(board, { number: 5, title: 'Appointing the contractor', scale: 'Not to scale' });
  const bases = { roof: 322, openings: 520, walls: 724, frame: 930 };
  for (const [name, base] of Object.entries(bases)) {
    if (name === 'frame') continue;
    const at = axon(LEFT, base, SCALE, B);
    const next = { roof: 'openings', openings: 'walls', walls: 'frame' }[name];
    const low = axon(LEFT, bases[next], SCALE, B);
    for (const [x, y] of [[0, 0], [B, 0], [B, D]]) board.line(...at(x, y, 0), ...low(x, y, name === 'openings' ? 1.15 : name === 'walls' ? 2.7 : 0), W.hair, { dash: '3 7' });
  }
  for (const name of ['frame', 'walls', 'openings', 'roof']) layers[name](board, bases[name]);

  const x0 = 862;
  const unit = 3.75; // sheet units per percent
  const top = 150;
  const row = 98;
  board.text('Three offers, read trade by trade', 640, 82, 27, { cut: 'title' });
  const looks = { A: { fill: INK, weight: W.light }, B: { fill: SHOAL, weight: W.light }, C: { fill: WHITE, weight: W.edge } };
  ['A', 'B', 'C'].forEach((name, i) => {
    board.rect(x0 + i * 102, 104, 26, 16, looks[name]);
    board.text(`Offer ${name}`, x0 + 35 + i * 102, 118, 17);
  });
  const estimate = x0 + 100 * unit;
  board.line(estimate, top - 8, estimate, top + row * 7 - 6, W.edge, { color: MAGENTA, dash: '10 6' });
  board.text('estimate', estimate, top - 32, 17, { anchor: 'middle', color: MAGENTA });
  TRADES.forEach(([trade, offers, layer], i) => {
    const y = top + i * row;
    board.line(640, y - 6, 1400, y - 6, W.hair);
    board.text(trade, 640, y + 40, 19, { cut: 'bold' });
    offers.forEach((value, k) => {
      const look = looks['ABC'[k]];
      const by = y + 8 + k * 24;
      if (value) board.rect(x0, by, value * unit, 17, look);
      else {
        board.rect(x0, by, 100 * unit, 17, { weight: W.light, color: MAGENTA, dash: '5 5' });
        board.label('B has not priced this', x0 + 12, by + 14, 16, { color: MAGENTA, cut: 'bold' });
      }
    });
    if (layer) {
      const base = bases[layer];
      const from = axon(LEFT, base, SCALE, B)(B, D, layer === 'frame' ? 1.4 : layer === 'walls' ? 0.6 : 0.1);
      board.circle(from[0] + 3, from[1], 3.4, { fill: INK, weight: 0 });
      board.stroke([[from[0] + 3, from[1]], [588, from[1]], [610, y + 34], [632, y + 34]], W.light);
    }
  });
  board.label('Why so low?', x0 + 62 * unit + 14, top + 6 * row + 71, 17, { color: MAGENTA, cut: 'bold' });
  board.text('Bars are examples and show proportion, not money.', 640, top + 7 * row + 16, 16, { cut: 'slope' });
  board.text('A gap in an offer is a question to ask before signing.', 640, top + 7 * row + 42, 16);
}
