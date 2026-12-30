/** Concept: freehand massing between two neighbours, with the three moves that make it. */
import { axon } from '../lib/axon.mjs';
import { BUILD, COURT, LEVEL } from '../lib/building.mjs';
import { canopy, person } from '../lib/scenery.mjs';
import { bezier, flow, head, marker, rough } from '../lib/sketch.mjs';
import { BUFF, INK, MAGENTA, PALE, SHOAL, W, WHITE, frame } from '../lib/sheet.mjs';

const [B, D, H] = [BUILD.width, BUILD.depth, LEVEL.parapet];

function block(board, at, [x0, y0, x1, y1, h], options = {}, fills = {}) {
  const p = (...v) => at(...v);
  const front = [p(x0, y0, 0), p(x1, y0, 0), p(x1, y0, h), p(x0, y0, h)];
  const side = [p(x1, y0, 0), p(x1, y1, 0), p(x1, y1, h), p(x1, y0, h)];
  const top = [p(x0, y0, h), p(x1, y0, h), p(x1, y1, h), p(x0, y1, h)];
  for (const face of [front, side, top]) board.fill(face, WHITE);
  if (fills.side) marker(board, side, fills.side);
  if (fills.front) marker(board, front, fills.front);
  rough(board, front, { ...options, close: true });
  rough(board, [side[0], side[1], side[2], side[3]], options);
  rough(board, [top[2], top[3], top[0]], options);
}

/** The nearer neighbour is drawn as if on tracing paper, so the foot of the court shows through. */
function ghostBlock(board, at, [x0, y0, x1, y1, h], options) {
  const outline = [at(x0, y0, 0), at(x1, y0, 0), at(x1, y1, 0), at(x1, y1, h), at(x0, y1, h), at(x0, y0, h)];
  board.fill(outline, WHITE, 0.66);
  rough(board, [at(x0, y0, 0), at(x1, y0, 0), at(x1, y1, 0), at(x1, y1, h), at(x0, y1, h)], options);
  rough(board, [at(x0, y0, h), at(x1, y0, h), at(x1, y1, h)], options);
  rough(board, [at(x0, y0, h), at(x0, y1, h)], options);
  rough(board, [at(x1, y0, 0), at(x1, y0, h)], options);
  rough(board, [at(x0, y0, 0), at(x0, y0, h)], options);
}

function massing(board) {
  const at = axon(440, 772, 24.5, B);
  const ghost = { w: W.light, passes: 2, amp: 2.2, over: 10 };
  // Street edge.
  rough(board, [at(-6.8, -3, 0), at(13, -3, 0)], { w: W.light });
  rough(board, [at(-6.2, -4.2, 0), at(12, -4.2, 0)], { w: W.hair });
  block(board, at, [-6.4, 0.6, -0.1, 12, 8.6], ghost);

  const p = (...v) => at(...v);
  const bold = { w: W.profile, amp: 2.6, over: 11 };
  const front = [p(0, 0, 0), p(B, 0, 0), p(B, 0, H), p(0, 0, H)];
  const side = [p(B, 0, 0), p(B, D, 0), p(B, D, H), p(B, 0, H)];
  const top = [p(0, 0, H), p(B, 0, H), p(B, D, H), p(0, D, H)];
  for (const face of [front, side, top]) board.fill(face, WHITE);
  marker(board, side, { angle: 62, gap: 12, w: 8 });
  // The court, cut open so the idea shows from outside.
  const { x0, y0, y1 } = COURT;
  const slot = [p(B, y0, 0.5), p(B, y1, 0.5), p(B, y1, H), p(B, y0, H)];
  board.fill(slot, WHITE);
  board.fill([p(x0, y0, H), p(B, y0, H), p(B, y1, H), p(x0, y1, H)], WHITE);
  marker(board, [p(x0, y1, 0.5), p(B, y1, 0.5), p(B, y1, H), p(x0, y1, H)], { angle: 88, gap: 12, w: 8, color: PALE });
  rough(board, slot, { w: W.profile, amp: 2, over: 5 });
  rough(board, [p(B, y0, H), p(x0, y0, H), p(x0, y1, H), p(B, y1, H)], { w: W.profile, amp: 2, over: 5 });
  rough(board, [p(x0, y1, H), p(x0, y1, 8.6)], { w: W.light, amp: 1.5, over: 2 });
  for (const z of LEVEL.floors.slice(1)) rough(board, [p(B, y0, z), p(B, y1, z)], { w: W.hair, passes: 1, over: 4 });

  // Shop glow and three ledges on the west front.
  marker(board, [p(1.5, 0, 0.6), p(7.2, 0, 0.6), p(7.2, 0, 3.0), p(1.5, 0, 3.0)], { angle: -30, gap: 9, w: 8, color: BUFF });
  rough(board, [p(1.5, 0, 0.6), p(7.2, 0, 0.6), p(7.2, 0, 3.0), p(1.5, 0, 3.0)], { w: W.edge, close: true, over: 4 });
  rough(board, [p(4.2, 0, 0.6), p(4.2, 0, 3.0)], { w: W.light, over: 3 });
  for (const z of LEVEL.floors.slice(1)) {
    rough(board, [p(0.9, 0, z + 0.7), p(3.6, 0, z + 0.7), p(3.6, 0, z + 2.05), p(0.9, 0, z + 2.05)], { w: W.light, close: true, over: 3, passes: 1 });
    rough(board, [p(5.1, 0, z + 0.9), p(6.6, 0, z + 0.9), p(6.6, 0, z + 2.05), p(5.1, 0, z + 2.05)], { w: W.light, close: true, over: 3, passes: 1 });
    const ledge = [p(-0.1, -0.9, z + 2.2), p(B + 0.1, -0.9, z + 2.2), p(B + 0.1, 0, z + 2.2), p(-0.1, 0, z + 2.2)];
    board.fill(ledge, WHITE);
    rough(board, ledge, { w: W.edge, close: true, over: 4, passes: 1 });
    rough(board, [ledge[0], ledge[1]], { w: W.cut, over: 5, amp: 1.6 });
  }
  rough(board, front, { ...bold, close: true });
  rough(board, [side[0], side[1], side[2]], bold);
  rough(board, [p(B, 0, H), p(B, y0, H)], bold);
  rough(board, [p(B, y1, H), p(B, D, H), p(0, D, H), p(0, 0, H)], bold);
  // A tree at the foot of the court.
  const [cx, cy] = at(6.9, 6.6, 0.5);
  flow(board, bezier([cx, cy], [cx - 2, cy - 20], [cx + 3, cy - 40], [cx, cy - 62], 6), { w: W.profile, amp: 1 });
  for (const [r, w] of [[25, W.edge], [26.5, W.hair]]) canopy(board, cx, cy - 74, r, r * 0.95, board.random, r === 25 ? WHITE : 'none', w, 9);
  ghostBlock(board, at, [B + 0.1, 0.8, B + 6.4, 11, 5.4], ghost);
  return at;
}

function climate(board, at) {
  const day = bezier([842, 372], [800, 40], [330, -10], [104, 392], 40);
  const suns = [[day[4], 13, 'morning', [-6, 37], 'end'], [day[19], 15, 'noon', [0, -30], 'middle'], [day[38], 27, 'low west', [-84, 58], 'start']];
  const open = ([x, y]) => suns.every(([[cx, cy], r]) => Math.hypot(x - cx, y - cy) > r + 5);
  for (let i = 0; i < 37; i += 2) if (open(day[i]) && open(day[i + 1])) board.stroke([day[i], day[i + 1]], W.light, { color: MAGENTA });
  for (const [[x, y], r, label, [dx, dy], anchor] of suns) {
    board.circle(x, y, r + 3, { fill: WHITE, weight: 0 });
    const ring = (k) => Array.from({ length: 23 }, (_, i) => { const a = (i / 20) * 6.283; return [x + Math.cos(a) * (r + k), y + Math.sin(a) * (r + k)]; });
    flow(board, ring(0), { color: MAGENTA, w: W.profile, amp: 1.4 });
    board.text(label, x + dx, y + dy, 19, { cut: 'slope', anchor, color: MAGENTA });
  }
  board.text('sun', 56, 412, 19, { cut: 'slope', color: MAGENTA });
  for (const [dy, reach] of [[-6, 0], [20, 6], [46, 0]]) {
    const ray = bezier([138, 372 + dy], [170, 384 + dy], [196, 396 + dy], [232 + reach, 410 + dy], 8);
    flow(board, ray, { color: MAGENTA, w: W.edge, amp: 1, passes: 1 });
    head(board, ray, { color: MAGENTA, size: 11, w: W.edge });
  }
  // Air comes in from the road and leaves through the top of the court.
  const wind = [...bezier([70, 640], [150, 700], [215, 610], [300, 604], 14), ...bezier([300, 604], [420, 590], [560, 640], [585, 430], 14), ...bezier([585, 430], [592, 330], [560, 200], [668, 128], 14)];
  board.soft(wind.slice(0, 13), 6, { color: SHOAL });
  board.soft(wind.slice(26), 6, { color: SHOAL });
  board.soft(wind.slice(12, 27), 4, { color: SHOAL, dash: '10 9' });
  head(board, wind, { color: SHOAL, size: 24, w: 6 });
  board.text('breeze', 58, 806, 19, { cut: 'slope' });
  board.text('from the road', 58, 829, 19, { cut: 'slope' });
  const beam = bezier([563, 131], [562, 180], [555, 250], [550, 326], 9);
  flow(board, beam, { color: MAGENTA, w: W.profile, amp: 1.2 });
  head(board, beam, { color: MAGENTA, size: 15 });
}

function moves(board) {
  const sheet = [[918, 66], [1394, 58], [1400, 852], [924, 858]];
  board.fill(sheet, BUFF, 0.42);
  for (const [x, y, a] of [[906, 56, -38], [1370, 52, 40]]) {
    const [c, s] = [Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180)];
    board.fill([[0, 0], [54, 0], [54, 20], [0, 20]].map(([u, v]) => [x + u * c - v * s, y + u * s + v * c]), PALE);
  }
  const steps = [
    ['Fill the plot', 'Party walls both sides,', 'the middle stays dark.'],
    ['Open the middle', 'One court, open to the sky,', 'lights every floor.'],
    ['Shade the west', 'Deep ledges stop low sun', 'and heavy rain.'],
  ];
  steps.forEach(([title, one, two], i) => {
    const at = axon(1036, 318 + i * 250, 9.6, B);
    const line = { w: W.edge, amp: 1.5, over: 5 };
    block(board, at, [0, 0, B, D, H], line, { side: { angle: 62, gap: 8, w: 5 } });
    if (i > 0) {
      const { x0, y0, y1 } = COURT;
      const slot = [at(B, y0, 0.4), at(B, y1, 0.4), at(B, y1, H), at(B, y0, H)];
      board.fill(slot, WHITE);
      board.fill([at(x0, y0, H), at(B, y0, H), at(B, y1, H), at(x0, y1, H)], WHITE);
      rough(board, slot, { ...line, over: 2 });
      rough(board, [at(B, y0, H), at(x0, y0, H), at(x0, y1, H), at(B, y1, H)], { ...line, over: 2 });
      const [lx, ly] = at(6, 6.6, H);
      const ray = bezier([lx + 2, ly - 52], [lx, ly - 30], [lx, ly - 10], [lx, ly + 30], 6);
      flow(board, ray, { color: MAGENTA, w: W.profile, amp: 1 });
      head(board, ray, { color: MAGENTA, size: 11 });
    } else {
      const [qx, qy] = at(B, 6.6, 7);
      board.text('?', qx, qy + 14, 44, { cut: 'title', anchor: 'middle' });
    }
    if (i > 1) for (const z of LEVEL.floors.slice(1)) rough(board, [at(-0.2, -1.2, z + 2.2), at(B + 0.2, -1.2, z + 2.2)], { w: W.cut, over: 3, amp: 1 });
    board.text(title, 1168, 234 + i * 250, 23, { cut: 'bold' });
    board.text(one, 1168, 262 + i * 250, 17.5);
    board.text(two, 1168, 285 + i * 250, 17.5);
  });
}

export function draw(board) {
  frame(board, { number: 1, title: 'Concept design', scale: 'Freehand' });
  const at = massing(board);
  climate(board, at);
  moves(board);
  const street = (x, y) => at(x, -3.5, y);
  person(board, Object.assign(street, { scale: 24.5 }), 3.2, 0, { pose: 'walk', color: INK });
  person(board, Object.assign(street, { scale: 24.5 }), 9.6, 0, { pose: 'robe', color: INK, face: -1, height: 1.6 });
  board.text('A narrow plot, lit from the middle', 60, 912, 27, { cut: 'title' });
  board.text('7.5 m wide, 18 m deep, a building on either side. A shop below and three homes above.', 60, 944, 17.5);
  board.text('neighbour', ...at(-4.0, 0.6, 3.6), 19, { cut: 'slope', anchor: 'middle', rotate: 30 });
  board.text('neighbour', ...at(B + 3.6, 0.8, 0.9), 19, { cut: 'slope', anchor: 'middle', rotate: 30 });
}
