/** Working drawings: wall section at a window, 1:10, and the drip at 1:2, both at A3. */
import { concrete } from '../lib/hatch.mjs';
import { arrow, dimensions } from '../lib/plan.mjs';
import { INK, MAGENTA, PALE, SHOAL, W, WHITE, frame } from '../lib/sheet.mjs';

const S = 344.8; // 1:10 at A3, units per metre
const FACE = 418; // outer face of the brick wall
const UP = 1162.4; // sheet y of level 0 for the upper part
const LOW = 912; // sheet y of level 0 for the lower part
const X = (m) => FACE + m * S;
const upper = (z) => UP - z * S;
const lower = (z) => LOW - z * S;
const ring = (y, points) => points.map(([m, z]) => [X(m), y(z)]);
const END = 0.98; // where the room side is broken off

const cutConcrete = (board, points) => {
  board.stroke(points, W.cut, { close: true, fill: WHITE });
  concrete(board, points, { gap: 15, size: 5 });
};
const cutBrick = (board, points, courses) => {
  board.stroke(points, W.cut, { close: true, fill: WHITE });
  board.hatch([points], { angle: -45, gap: 11, w: W.light });
  for (const y of courses) board.line(points[0][0], y, points[1][0], y, W.hair);
};
const bar = (board, x, y, r = 3.4) => board.circle(x, y, r, { fill: INK, weight: 0 });
const tie = (board, x0, y0, x1, y1) => board.rect(x0, y0, x1 - x0, y1 - y0, { weight: W.edge });

function breakLine(board, x0, x1, y) {
  const m = (x0 + x1) / 2;
  board.stroke([[x0, y], [m - 14, y], [m - 5, y - 12], [m + 5, y + 12], [m + 14, y], [x1, y]], W.light);
}
function breakSide(board, x, y0, y1) {
  const m = (y0 + y1) / 2;
  board.stroke([[x, y0], [x, m - 14], [x - 12, m - 5], [x + 12, m + 5], [x, m + 14], [x, y1]], W.light);
}

/** The room side is broken off, so no solid edge is drawn there. */
function clearEnd(board, y0, y1) {
  board.fill([[X(END) - 1.5, y0], [X(END) + 7, y0], [X(END) + 7, y1], [X(END) - 1.5, y1]], WHITE);
  breakSide(board, X(END) - 1.5, y0, y1);
}

function floorLayers(board, y) {
  const top = y(0) - 0.05 * S;
  board.rect(X(0.242), top, (END - 0.242) * S, 0.05 * S, { fill: WHITE, weight: W.light });
  board.line(X(0.242), top + 4, X(END), top + 4, W.light);
  for (let m = 0.54; m < END; m += 0.3) board.line(X(m), top, X(m), top + 4, W.light);
  board.rect(X(0.242), top - 0.1 * S, 5, 0.1 * S, { fill: WHITE, weight: W.light });
}

function upperPart(board) {
  const y = (z) => upper(z);
  // Beam and slab are cast together.
  cutConcrete(board, ring(y, [[0, 3], [END, 3], [END, 2.85], [0.23, 2.85], [0.23, 2.55], [0, 2.55]]));
  tie(board, X(0.03), y(2.97), X(0.2), y(2.58));
  for (const m of [0.045, 0.185]) for (const z of [2.955, 2.595]) bar(board, X(m), y(z), 4.2);
  bar(board, X(0.115), y(2.595), 4.2);
  board.stroke(ring(y, [[0.05, 2.9], [0.05, 2.975], [0.72, 2.975]]), W.edge);
  board.stroke(ring(y, [[0.06, 2.872], [END, 2.872]]), W.edge);
  for (let m = 0.32; m < END - 0.03; m += 0.15) bar(board, X(m), y(2.884), 2.4);

  const course = (from, to) => { const list = []; for (let z = from + 0.075; z < to - 0.01; z += 0.075) list.push(y(z)); return list; };
  cutBrick(board, ring(y, [[0, 2.55], [0.23, 2.55], [0.23, 2.25], [0, 2.25]]), course(2.25, 2.55));
  // Wall of the floor above, broken off.
  cutBrick(board, [[X(0), 66], [X(0.23), 66], [X(0.23), y(3)], [X(0), y(3)]], course(3, 3.16));
  board.fill([[X(-0.04), 56], [X(0.27), 56], [X(0.27), 68], [X(-0.04), 68]], WHITE);
  breakLine(board, X(-0.07), X(0.3), 68);

  // Lintel with chajja: a cantilever, so its main steel lies near the top.
  const chajja = ring(y, [[0.23, 2.25], [0, 2.25], [-0.75, 2.213], [-0.75, 2.13], [0, 2.13], [0, 2.1], [0.23, 2.1]]);
  cutConcrete(board, chajja);
  tie(board, X(0.03), y(2.225), X(0.2), y(2.125));
  for (const m of [0.045, 0.185]) for (const z of [2.212, 2.138]) bar(board, X(m), y(z), 3.4);
  board.stroke(ring(y, [[0.185, 2.14], [0.185, 2.222], [0, 2.228], [-0.72, 2.194], [-0.72, 2.15]]), W.edge);
  for (let m = -0.62; m < -0.02; m += 0.15) bar(board, X(m), y(2.19 + (m + 0.75) * 0.047), 2.4);

  // Plaster: two coats outside, one inside, and the drip formed in the soffit coat.
  const outside = [[0, 2.27], [-0.02, 2.27], [-0.02, 3.17]];
  board.stroke([...ring(y, outside), [X(0), 66]], W.light);
  board.stroke(ring(y, [[-0.02, 2.268], [-0.77, 2.231], [-0.77, 2.112], [-0.735, 2.112], [-0.735, 2.13], [-0.71, 2.13], [-0.71, 2.112], [-0.02, 2.112], [-0.02, 2.085], [0.07, 2.085]]), W.light);
  board.stroke(ring(y, [[END, 2.838], [0.242, 2.838], [0.242, 2.085], [0.15, 2.085]]), W.light);
  floorLayers(board, (z) => upper(3 + z));
  clearEnd(board, y(3.09), y(2.8));
}

function windowParts(board) {
  const frameBox = (y0, y1) => board.rect(X(0.08), y0, 0.06 * S, y1 - y0, { fill: PALE, weight: W.profile });
  const head = upper(2.085);
  frameBox(head, head + 17);
  board.rect(X(0.09), head + 17, 0.04 * S, 15, { fill: WHITE, weight: W.edge });
  const sill = lower(0.905);
  frameBox(sill - 17, sill);
  board.rect(X(0.09), sill - 32, 0.04 * S, 15, { fill: WHITE, weight: W.edge });
  const glass = [X(0.104), X(0.118)];
  for (const x of glass) {
    board.line(x, head + 32, x, 505, W.edge);
    board.line(x, 548, x, sill - 32, W.edge);
  }
  breakLine(board, X(-0.02), X(0.25), 505);
  breakLine(board, X(-0.02), X(0.25), 548);
  // Seen beyond: the reveal.
  board.line(X(0.242), head, X(0.242), 500, W.hair);
  board.line(X(0.242), 553, X(0.242), sill, W.hair);
  board.line(X(-0.02), head, X(-0.02), 500, W.hair);
  board.line(X(-0.02), 553, X(-0.02), sill, W.hair);
}

function lowerPart(board) {
  const y = lower;
  const courses = Array.from({ length: 10 }, (_, i) => y(0.09 + i * 0.075)).filter((v) => v > y(0.84));
  cutConcrete(board, [[X(0), y(0)], [X(END), y(0)], [X(END), y(-0.15)], [X(0.23), y(-0.15)], [X(0.23), 978], [X(0), 978]]);
  board.stroke([[X(0.05), y(-0.1)], [X(0.05), y(-0.025)], [X(0.72), y(-0.025)]], W.edge);
  board.line(X(0.06), y(-0.128), X(END), y(-0.128), W.edge);
  for (let m = 0.32; m < END - 0.03; m += 0.15) bar(board, X(m), y(-0.116), 2.4);
  for (const m of [0.045, 0.185]) bar(board, X(m), y(-0.045), 4.2);
  board.stroke([[X(0.03), 978], [X(0.03), y(-0.03)], [X(0.2), y(-0.03)], [X(0.2), 978]], W.edge);
  board.fill([[X(-0.05), 972], [X(0.28), 972], [X(0.28), 984], [X(-0.05), 984]], WHITE);
  breakLine(board, X(-0.07), X(0.3), 973);
  cutBrick(board, [[X(0), y(0.86)], [X(0.23), y(0.86)], [X(0.23), y(0)], [X(0), y(0)]], courses);
  // Stone sill falls outward and stands clear of the plaster.
  board.stroke(ring(y, [[-0.06, 0.876], [0.08, 0.9], [0.25, 0.9], [0.25, 0.862], [0.0, 0.862], [-0.035, 0.857], [-0.035, 0.847], [-0.047, 0.845], [-0.047, 0.838], [-0.06, 0.838]]), W.profile, { close: true, fill: SHOAL });
  board.stroke([[X(-0.02), y(0.85)], [X(-0.02), 966]], W.light);
  board.stroke([[X(0.242), y(0.86)], [X(0.242), y(0.15)]], W.light);
  floorLayers(board, y);
  board.line(X(0.242), y(-0.162), X(END), y(-0.162), W.light);
  board.line(X(0.242), y(-0.162), X(0.242), 966, W.light);
  clearEnd(board, y(0.09), y(-0.2));
}

/** Leaders run flat from a common margin, then to a dot on the thing they name. */
function notes(board) {
  const right = [
    [[0.62, upper(3.045)], 'Floor tile on 40 mm bed', 92],
    [[0.7, upper(2.93)], 'Slab, 150 mm reinforced concrete', 150],
    [[0.2, upper(2.7)], 'Beam, 230 × 450', 222],
    [[0.17, upper(2.4)], 'Brick in cement mortar, 230 mm', 296],
    [[0.21, upper(2.17)], 'Lintel and chajja cast together', 370],
    [[0.13, upper(2.06)], 'Window frame, sealed all round', 440],
    [[0.2, lower(0.882)], 'Stone sill, sloped to the outside', 622],
    [[0.242, lower(0.5)], 'Inside plaster, 12 mm', 742],
  ];
  const margin = X(END) + 26;
  for (const [[m, y], label, at] of right) {
    board.circle(X(m), y, 3.6, { fill: MAGENTA, weight: 0 });
    board.stroke([[X(m), y], [Math.min(margin - 30, X(m) + 60 + Math.abs(at - y)), at], [margin, at]], W.light, { color: MAGENTA });
    board.text(label, margin + 8, at + 6, 17.5);
  }
  const left = [
    [[-0.02, upper(2.72)], ['Outside plaster, 20 mm,', 'two coats'], 214],
    [[-0.2, upper(2.214)], ['Main steel near the top'], 288],
    [[-0.42, upper(2.238)], ['Chajja, 750 mm deep,', 'top falls 1 in 20'], 336, 1],
  ];
  const start = 112;
  for (const [[m, y], lines, at, row = 0] of left) {
    const [width, from] = [board.type.width(lines[row], 17.5), at + row * 21];
    board.circle(X(m), y, 3.6, { fill: MAGENTA, weight: 0 });
    board.stroke([[start + width + 8, from], [start + width + 26, from], [X(m), y]], W.light, { color: MAGENTA });
    lines.forEach((line, i) => board.text(line, start, at + 6 + i * 21, 17.5));
  }
  board.text('outside', 176, 640, 19, { cut: 'slope' });
  board.text('inside', 640, 690, 19, { cut: 'slope' });
}

function drip(board) {
  const [cx, cy, r] = [1224, 258, 172];
  const s = 1724; // 1:2
  const at = (m, z) => [cx - 84 + (m + 0.75) * s, cy + 66 - (z - 2.13) * s];
  const end = -0.632;
  const body = [[end, 2.2212], [-0.75, 2.213], [-0.75, 2.13], [end, 2.13]].map(([m, z]) => at(m, z));
  board.circle(cx, cy, r, { fill: WHITE, weight: W.edge, color: MAGENTA, dash: '12 6' });
  board.stroke(body, W.profile, { close: true });
  concrete(board, body, { gap: 21, size: 8 });
  const coat = [[end, 2.2392], [-0.77, 2.231], [-0.77, 2.112], [-0.735, 2.112], [-0.735, 2.13], [-0.715, 2.13], [-0.715, 2.112], [end, 2.112]].map(([m, z]) => at(m, z));
  board.stroke(coat, W.cut);
  const inner = at(end - 0.004, 2.206);
  board.line(at(-0.735, 2.2)[0], at(-0.735, 2.2)[1], inner[0], inner[1] - 3, W.profile);
  // Water runs down the face, along the lip, and lets go at the groove.
  board.stroke([[end, 2.246], [-0.777, 2.238], [-0.777, 2.106], [-0.741, 2.106]].map(([m, z]) => at(m, z)), 3.4, { color: SHOAL });
  for (const [k, size] of [[0, 7], [1, 6], [2, 5]]) {
    const [x, y] = [at(-0.748, 0)[0], at(0, 2.098)[1] + k * 25 + 6];
    board.curve(`M${x} ${y - size * 1.6}C${x + size} ${y} ${x + size} ${y + size} ${x} ${y + size}C${x - size} ${y + size} ${x - size} ${y} ${x} ${y - size * 1.6}Z`, 0, { fill: SHOAL });
  }
  const edge = at(end, 2.17)[0];
  board.fill([[edge - 1, at(0, 2.26)[1]], [edge + 8, at(0, 2.26)[1]], [edge + 8, at(0, 2.1)[1]], [edge - 1, at(0, 2.1)[1]]], WHITE);
  breakSide(board, edge - 1, at(0, 2.252)[1], at(0, 2.104)[1]);
  const groove = at(-0.725, 2.124);
  arrow(board, [[groove[0] + 47, groove[1] + 58], [groove[0] + 6, groove[1] + 12]], W.edge, { color: MAGENTA });
  board.text('groove', groove[0] + 53, groove[1] + 66, 17, { color: MAGENTA });
  board.text('Drip at the edge, 1:2', cx, cy + r + 34, 20, { cut: 'bold', anchor: 'middle' });
  board.text('Rain cannot creep back to the wall', cx, cy + r + 58, 16, { anchor: 'middle' });
  // Where it is on the main section.
  const [mx, my] = [X(-0.745), upper(2.16)];
  board.circle(mx, my, 30, { weight: W.edge, color: MAGENTA, dash: '7 5' });
}

function legend(board) {
  const x = 1062;
  const y = 604;
  board.text('Materials in section', x, y, 20, { cut: 'bold' });
  const box = (i) => { const top = y + 20 + i * 54; return [[x, top], [x + 66, top], [x + 66, top + 38], [x, top + 38]]; };
  const items = [['Reinforced concrete', (r) => cutConcrete(board, r)], ['Brickwork', (r) => cutBrick(board, r, [])], ['Stone', (r) => board.stroke(r, W.profile, { close: true, fill: SHOAL })], ['Frame', (r) => board.stroke(r, W.profile, { close: true, fill: PALE })]];
  items.forEach(([label, sample], i) => { sample(box(i)); board.text(label, x + 82, y + 45 + i * 54, 17.5); });
}

export function draw(board) {
  frame(board, { number: 4, title: 'Working drawings', scale: '1:10 at A3' });
  board.text('Wall section at a window', 60, 74, 21, { cut: 'bold' });
  upperPart(board);
  lowerPart(board);
  windowParts(board);
  const pieces = [[lower(0), lower(0.9), '900'], [lower(0.9), upper(2.1), '1200'], [upper(2.1), upper(2.25), '150'], [upper(2.25), upper(2.55), '300'], [upper(2.55), upper(3), '450']];
  const x = 76;
  board.line(x, lower(0), x, upper(3), W.hair);
  for (const y of [lower(0), lower(0.9), upper(2.1), upper(2.25), upper(2.55), upper(3)]) board.line(x - 5, y + 5, x + 5, y - 5, W.edge);
  board.fill([[x - 9, 518], [x + 9, 518], [x + 9, 535], [x - 9, 535]], WHITE);
  board.line(x - 8, 521, x + 8, 515, W.light);
  board.line(x - 8, 538, x + 8, 532, W.light);
  for (const [a, b, label] of pieces) board.text(label, x - 9, (a + b) / 2 + (label === '1200' ? 62 : 0), 16, { anchor: 'middle', rotate: -90 });
  dimensions(board, [-0.75, 0], X, 'h', 488, { from: 456, side: 1, size: 16 });
  notes(board);
  drip(board);
  legend(board);
}
