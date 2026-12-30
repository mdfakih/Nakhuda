/** Preliminary design: typical floor plan, 1:50 at A3. */
import { BUILD, COURT, GRID, LEVEL, STAIR, WALLS, columns, solids } from '../lib/building.mjs';
import { arrow, dimensions, drafter, gridBubble, northArrow, quad, scaleBar, view } from '../lib/plan.mjs';
import { INK, MAGENTA, PALE, W, WHITE, frame } from '../lib/sheet.mjs';

const SCALE = 68.95;
const OX = 226;
const OY = 212;

function furniture(d) {
  const { box, circle, rounded, line } = d;
  const thin = W.hair;
  // Living: window seat, sofa, chairs, low table, screen wall.
  box(0.95, 0.27, 3.55, 0.72, thin);
  [1.6, 2.25, 2.9].forEach((x) => line(x, 0.27, x, 0.72, thin));
  rounded(0.27, 1.45, 1.12, 3.6, 0.08, thin);
  line(0.47, 1.45, 0.47, 3.6, thin);
  [2.15, 2.88].forEach((y) => line(0.47, y, 1.12, y, thin));
  rounded(1.5, 2.05, 2.05, 3.05, 0.06, thin);
  rounded(1.35, 3.85, 2.05, 4.55, 0.08, thin);
  line(1.35, 4.37, 2.05, 4.37, thin);
  box(3.85, 1.0, 4.2, 2.45, thin);
  // Kitchen and dining.
  d.path([[0.23, 10.55], [0.83, 10.55], [0.83, 12.67], [3.3, 12.67], [3.3, 13.27]], thin);
  rounded(1.55, 12.78, 2.3, 13.18, 0.05, thin);
  circle(2.12, 12.98, 0.03, { weight: thin });
  [[0.42, 11.2], [0.42, 11.6], [0.66, 11.2], [0.66, 11.6]].forEach(([x, y]) => circle(x, y, 0.095, { weight: thin }));
  box(0.28, 10.98, 0.78, 11.8, thin);
  box(3.4, 12.62, 4.05, 13.24, thin);
  line(3.4, 12.62, 4.05, 13.24, 0.5);
  rounded(2.05, 10.75, 2.9, 12.15, 0.05, thin);
  [[1.72, 11.0], [1.72, 11.62], [2.97, 11.0], [2.97, 11.62]].forEach(([x, y]) => rounded(x - 0.02, y - 0.02, x + 0.28, y + 0.38, 0.05, thin));
  // Two bedrooms: head of bed on the party wall.
  for (const [y0, robe] of [[0.95, [5.22, 3.1, 7.24, 3.66]], [11.05, [5.5, 9.63, 7.25, 10.2]]]) {
    rounded(5.25, y0, 7.22, y0 + 1.5, 0.05, thin);
    rounded(6.72, y0 + 0.1, 7.12, y0 + 0.7, 0.06, thin);
    rounded(6.72, y0 + 0.8, 7.12, y0 + 1.4, 0.06, thin);
    d.path([[6.55, y0], [6.55, y0 + 1.5]], thin);
    d.path([[6.55, y0 + 1.05], [6.05, y0 + 1.5]], thin);
    box(6.82, y0 - 0.42, 7.22, y0 - 0.05, thin);
    const [x0, r0, x1, r1] = robe;
    box(x0, r0, x1, r1, thin);
    line(x0, (r0 + r1) / 2, x1, (r0 + r1) / 2, 0.5, { dash: '5 4' });
  }
  // Baths.
  const pan = (y) => {
    box(7.07, y - 0.21, 7.26, y + 0.21, thin);
    d.path([[7.07, y - 0.15], [6.78, y - 0.18], [6.62, y - 0.1], [6.57, y], [6.62, y + 0.1], [6.78, y + 0.18], [7.07, y + 0.15]], thin);
  };
  pan(4.42);
  pan(8.9);
  rounded(5.25, 3.82, 5.75, 4.2, 0.07, thin);
  circle(5.5, 4.0, 0.12, { weight: thin });
  rounded(5.98, 9.13, 6.4, 9.47, 0.07, thin);
  circle(6.19, 9.3, 0.1, { weight: thin });
}

function stair(board, d) {
  const { x0, x1, y0, landing, tread, risers, flight } = STAIR;
  const first = y0 + landing;
  const last = first + tread * (risers - 1);
  for (let i = 0; i < risers; i++) {
    const y = first + i * tread;
    d.line(x0, y, x0 + flight, y, W.light);
    d.line(x1 - flight, y, x1, y, W.light);
  }
  d.box(x0 + flight, first - 0.05, x1 - flight, last + 0.05, W.light, { fill: WHITE });
  const middle = (x) => x + flight / 2;
  // The storey below is cut away along the break.
  const cut = first + tread * 5.4;
  const [bx0, bx1] = [x1 - flight - 0.04, x1 + 0.02];
  const zig = (o) => [[bx0, cut - 0.22 + o], [bx0 + 0.42, cut - 0.03 + o], [bx0 + 0.5, cut - 0.2 + o], [bx0 + 0.66, cut + 0.2 + o], [bx0 + 0.74, cut + 0.05 + o], [bx1, cut + 0.24 + o]];
  board.fill([...zig(0), ...zig(0.09).reverse()].map(([x, y]) => d.at(x, y)), WHITE);
  d.path(zig(0), W.light);
  d.path(zig(0.09), W.light);
  arrow(board, [d.at(middle(x1 - flight), first - 0.45), d.at(middle(x1 - flight), cut - 0.35)], W.edge);
  arrow(board, [d.at(middle(x0), first - 0.45), d.at(middle(x0), last - 0.1)], W.edge);
  board.circle(...d.at(middle(x1 - flight), first - 0.45), 3, { fill: INK, weight: 0 });
  board.circle(...d.at(middle(x0), first - 0.45), 3, { fill: INK, weight: 0 });
  board.text('UP', ...d.at(middle(x1 - flight) + 0.09, first - 0.95), 17, { cut: 'bold' });
  board.text('DN', ...d.at(middle(x0) + 0.09, first - 0.95), 17, { cut: 'bold' });
}

function walls(board, d) {
  for (const wall of WALLS) {
    for (const [a, b, type] of wall.openings) {
      const [x0, y0, x1, y1] = wall.along === 'x' ? [a, wall.rect[1], b, wall.rect[3]] : [wall.rect[0], a, wall.rect[2], b];
      if (type === 'window' || type === 'vent') {
        d.box(x0, y0, x1, y1, W.light, { fill: WHITE });
        const [mx, my] = [(x0 + x1) / 2, (y0 + y1) / 2];
        const off = 0.022;
        if (wall.along === 'x') [-off, off].forEach((o) => d.line(x0, my + o, x1, my + o, W.light));
        else [-off, off].forEach((o) => d.line(mx + o, y0, mx + o, y1, W.light));
      } else {
        const dash = type === 'gap' ? '7 5' : undefined;
        if (type === 'gap') { d.line(x0, y0, x1, y0, W.hair, { dash }); d.line(x0, y1, x1, y1, W.hair, { dash }); }
      }
    }
  }
  for (const wall of WALLS) for (const [x0, y0, x1, y1] of solids(wall)) d.solid(x0, y0, x1, y1);
  for (const [x0, y0, x1, y1] of columns()) d.solid(x0, y0, x1, y1);
  // Columns read as cut concrete inside the wall poché.
  for (const [x0, y0, x1, y1] of columns()) {
    d.solid(x0 + 0.03, y0 + 0.03, x1 - 0.03, y1 - 0.03, WHITE);
    board.hatch([quad(d.at, x0 + 0.03, y0 + 0.03, x1 - 0.03, y1 - 0.03)], { angle: 45, gap: 4.6, w: 1.5 });
  }
}

const doors = (d) => {
  d.door([4.235, 3.55], [0, -1], [1, 0], 0.9);
  d.door([4.35, 4.7], [0, -1], [1, 0], 0.75);
  d.door([2.78, 5.3], [0, 1], [1, 0], 1.0);
  d.door([4.27, 9.4], [0, -1], [1, 0], 0.9);
  d.door([5.415, 8.5], [0, 1], [1, 0], 0.7);
};

function room(board, d, name, size, x, y) {
  const [px, py] = d.at(x, y);
  board.label(name, px, py, 22, { cut: 'bold', anchor: 'middle' });
  board.label(size, px, py + 22, 16.5, { anchor: 'middle' });
}

export function draw(board) {
  frame(board, { number: 2, title: 'Preliminary design', scale: '1:50 at A3' });
  const at = view(OX, OY, SCALE);
  const d = drafter(board, at);
  const alongDepth = (y) => OX + y * SCALE;
  const alongWidth = (x) => OY + x * SCALE;

  d.solid(COURT.x0, COURT.y0, COURT.x1, COURT.y1, PALE);
  d.line(COURT.x0, COURT.y0, COURT.x1, COURT.y1, W.hair, { dash: '12 5 3 5' });
  d.line(COURT.x1, COURT.y0, COURT.x0, COURT.y1, W.hair, { dash: '12 5 3 5' });
  d.solid(4.35, 3.795, 7.27, 4.995, PALE);
  d.solid(5.415, 8.295, 7.27, 9.495, PALE);
  for (const [, x] of GRID.x) {
    board.line(OX - 118, alongWidth(x), OX, alongWidth(x), 0.7, { dash: '26 5 4 5' });
    board.line(alongDepth(BUILD.depth), alongWidth(x), alongDepth(BUILD.depth) + 24, alongWidth(x), 0.7);
  }
  for (const [, y] of GRID.y) {
    board.line(alongDepth(y), OY - 128, alongDepth(y), OY - 70, 0.7, { dash: '26 5 4 5' });
    board.line(alongDepth(y), OY - 30, alongDepth(y), OY, 0.7);
  }

  furniture(d);
  stair(board, d);
  walls(board, d);
  doors(d);

  // Chajja over the openings, above the cut, so dashed.
  const drop = LEVEL.chajja;
  d.path([[0, 0], [0, -drop], [7.5, -drop], [7.5, 0]], W.light, { dash: '9 6' });
  d.path([[0, 13.5], [0, 13.5 + drop], [7.5, 13.5 + drop], [7.5, 13.5]], W.light, { dash: '9 6' });
  board.text('chajja over', ...at(6.92, -0.28), 15, { cut: 'slope', anchor: 'middle', rotate: -90 });

  room(board, d, 'Living', '4.01 × 4.82 m', 3.15, 3.2);
  room(board, d, 'Bedroom', '2.92 × 3.45 m', 4.86, 1.7);
  room(board, d, 'Court', 'open to sky', 5.72, 6.645);
  room(board, d, 'Kitchen, dining', '3.89 × 3.52 m', 3.62, 11.2);
  room(board, d, 'Bedroom', '3.04 × 3.66 m', 4.76, 11.7);
  board.label('Passage', ...at(3.62, 7.35), 17, { anchor: 'middle' });
  board.text('Bath', ...at(6.28, 4.395), 16, { anchor: 'middle' });

  // Section A-A runs through the court.
  for (const px of [70, 1322]) {
    const [, py] = at(5.95, 0);
    board.line(px - 15, py, px + 15, py, W.cut, { color: MAGENTA });
    board.fill([[px - 9, py - 4], [px + 9, py - 4], [px, py - 19]], MAGENTA);
    board.text('A', px, py + 22, 20, { cut: 'bold', anchor: 'middle', color: MAGENTA });
  }

  const top = OY - 6;
  dimensions(board, [0, 0.23, 5.05, 5.2, 9.6, 9.75, 13.27, 13.5], alongDepth, 'h', OY - 34, { from: top, side: -1 });
  dimensions(board, [0.225, 5.07, 9.68, 13.275], alongDepth, 'h', OY - 70, { side: -1 });
  dimensions(board, [0, 13.5], alongDepth, 'h', OY - 104, { side: -1 });
  for (const [label, y] of GRID.y) gridBubble(board, label, alongDepth(y), OY - 142);
  const bottom = alongWidth(BUILD.width) + 6;
  dimensions(board, [0, 0.23, 3.68, 3.795, 4.995, 5.145, 8.145, 8.295, 9.495, 9.61, 13.27, 13.5], alongDepth, 'h', bottom + 34, { from: bottom, side: 1 });
  const left = alongDepth(-LEVEL.chajja) - 6;
  dimensions(board, [0, 0.9, 3.6, 5.1, 6.6, 7.5], alongWidth, 'v', left - 14, { from: left, side: -1 });
  dimensions(board, [0, 7.5], alongWidth, 'v', left - 44, { side: -1 });
  for (const [label, x] of GRID.x) gridBubble(board, label, left - 78, alongWidth(x));
  const right = alongDepth(BUILD.depth + LEVEL.chajja) + 6;
  dimensions(board, [0, 1.2, 2.7, 5.0, 6.5, 7.5], alongWidth, 'v', right + 20, { from: right, side: 1 });

  northArrow(board, 98, 912);
  scaleBar(board, 176, 936, SCALE, [0, 1, 2, 3, 5]);
  board.text('Typical floor plan, first to third floor', 176, 898, 21, { cut: 'bold' });
  board.text('Columns 230 × 450. Outer walls 230, court walls 150, partitions 115.', 560, 942, 15);
}
