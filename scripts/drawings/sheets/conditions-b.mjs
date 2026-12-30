/** Condition diagrams, last four: old lanes, light, damp, rules. 480 x 300, transparent. */
import { B, blockOf, dotted, drop, ground, idea, metres, solid } from '../lib/card.mjs';
import { concrete } from '../lib/hatch.mjs';
import { arrow } from '../lib/plan.mjs';
import { person } from '../lib/scenery.mjs';
import { INK, MAGENTA, PALE, SHOAL, WHITE } from '../lib/sheet.mjs';

/** Truck from above, nose to the right. */
function truck(board, x, y) {
  board.rect(x, y, 84, 40, { fill: WHITE, weight: B.line });
  for (let i = 1; i < 6; i++) board.line(x + i * 14, y + 4, x + i * 14, y + 36, B.thin);
  board.rect(x + 88, y + 2, 28, 36, { fill: INK, weight: B.line });
  solid(board, x + 104, y + 7, x + 110, y + 33, SHOAL);
}

const lanes = {
  title: 'A truck stops at the main road; bricks go down the narrow lane by handcart',
  draw(board) {
    // Plan. Road on the left, one lane between old blocks.
    const blocks = [
      [[152, 14], [262, 14], [262, 116], [152, 122]], [[270, 14], [350, 14], [350, 78], [270, 114]],
      [[358, 14], [466, 14], [466, 64], [358, 76]], [[152, 154], [250, 148], [250, 286], [152, 286]],
      [[258, 148], [330, 124], [330, 286], [258, 286]], [[418, 98], [466, 94], [466, 286], [418, 286]],
      [[338, 206], [410, 206], [410, 286], [338, 286]],
    ];
    for (const ring of blocks) {
      board.fill(ring, WHITE);
      board.hatch([ring], { angle: 45, gap: 9, w: 2 });
      board.stroke(ring, B.line, { close: true });
    }
    board.line(16, 14, 16, 286, B.line);
    board.line(82, 14, 82, 286, B.thin, { dash: '18 10' });
    truck(board, 22, 118);
    // The plot at the end of the lane.
    board.stroke([[338, 122], [410, 100], [410, 198], [338, 198]], B.heavy, { close: true, fill: SHOAL });
    dotted(board, [[148, 138], [188, 136]], 5.4, MAGENTA);
    dotted(board, [[262, 130], [300, 116], [344, 97], [362, 91]], 5.4, MAGENTA);
    idea(board, [[372, 92], [374, 152]], { w: 5.4, size: 24 });
    // Handcart from above, pulled towards the plot.
    board.rect(194, 124, 34, 22, { fill: WHITE, weight: B.line });
    for (let i = 0; i < 3; i++) for (let k = 0; k < 2; k++) solid(board, 197.4 + i * 10, 127.4 + k * 8.4, 204.6 + i * 10, 134 + k * 8.4, MAGENTA);
    board.line(228, 128, 243, 131, B.line);
    board.line(228, 142, 243, 137, B.line);
    board.circle(248, 134, 6.5, { fill: INK, weight: 0 });
  },
};

const light = {
  title: 'A central shaft brings daylight to rooms in the middle of a deep plot',
  draw(board) {
    const [x0, x1, s0, s1] = [66, 414, 204, 276];
    const floors = [[88, 82], [147, 64], [206, 48], [265, 36]];
    // Dim rooms, a bright shaft, and light that reaches less far on every floor down.
    solid(board, x0 + 8, 30, x1 - 8, 265, SHOAL);
    solid(board, s0, 30, s1, 272, WHITE);
    for (const [y, reach] of floors) {
      board.fill([[s0, y - 51], [s0, y], [s0 - reach, y]], PALE);
      board.fill([[s1, y - 51], [s1, y], [s1 + reach, y]], PALE);
      board.fill([[x0 + 8, y - 43], [x0 + 40, y], [x0 + 18, y], [x0 + 8, y - 17]], PALE);
      board.fill([[x1 - 8, y - 43], [x1 - 40, y], [x1 - 18, y], [x1 - 8, y - 17]], PALE);
    }
    // Outer walls with a window on every floor.
    for (const x of [x0, x1 - 9]) {
      const edges = [18, ...floors.flatMap(([y]) => [y - 43, y - 17]), 272];
      for (let i = 0; i < edges.length; i += 2) solid(board, x, edges[i], x + 9, edges[i + 1]);
    }
    for (const [y] of floors) {
      for (const [a, b] of [[x0, s0], [s1, x1]]) solid(board, a, y, b, y + 8);
      for (const x of [s0 - 5, s1]) solid(board, x, y - 13, x + 5, y + 8);
      for (const x of [x0 + 4.5, x1 - 4.5]) board.line(x, y - 43, x, y - 17, B.line, { cap: 'butt' });
    }
    for (const [a, b] of [[x0, s0], [s1, x1]]) solid(board, a, 29, b, 37);
    for (const x of [s0 - 5, s1]) solid(board, x, 18, x + 5, 37);
    ground(board, 275);
    idea(board, [[240, 3], [240, 250]], { w: 3, size: 19 });
    for (const [y] of floors) for (const turn of [-1, 1]) idea(board, [[240 + turn * 11, y - 62], [240 + turn * 58, y - 15]]);
    const at = (x, y) => metres(x, y, 24.5);
    person(board, at(148, 147), 0, 0, { pose: 'stand', height: 1.7 });
    person(board, at(334, 88), 0, 0, { pose: 'robe', height: 1.62, face: -1 });
    person(board, at(332, 206), 0, 0, { pose: 'reach', height: 1.6, face: -1 });
    person(board, at(142, 265), 0, 0, { pose: 'walk', height: 1.7 });
  },
};

const damp = {
  title: 'Damp air reaches steel that lies close to the surface; deeper concrete cover keeps it sound',
  draw(board) {
    // The top of the same column twice. Only the cover over the steel differs.
    const [top, bottom, width, bar] = [104, 264, 196, 15];
    const column = (x, cover, face, color, skip) => {
      const cut = [[x + width, bottom], [x + width * 0.56, bottom], [x + width * 0.53, bottom - 11], [x + width * 0.47, bottom + 11], [x + width * 0.44, bottom], [x, bottom]];
      const ring = [...face, ...cut];
      board.fill(ring, WHITE);
      concrete(board, ring, { gap: 21, size: 7, color: SHOAL, w: 1.8, dot: 3, skip });
      const link = [[x + 14, bottom - 4], [x + 14, top + cover], [x + width - 14, top + cover], [x + width - 14, bottom - 4]];
      board.stroke(link, 3.4, { color });
      board.stroke([[x, bottom], ...face, [x + width, bottom]], B.heavy);
      board.stroke(cut, B.thin);
      const bars = [x + 14 + bar + 1.5, x + width - 14 - bar - 1.5].map((px) => [px, top + cover + bar + 1.5]);
      for (const [px, py] of bars) board.circle(px, py, bar, { fill: color, weight: 0 });
      return bars;
    };
    const [left, right] = [20, 264];
    // Thin cover: the corner has broken away and the bar lies open.
    const spalled = [[left, top + 58], [left + 11, top + 52], [left + 19, top + 40], [left + 36, top + 42], [left + 50, top + 30], [left + 56, top + 14], [left + 70, top], [left + width, top]];
    const [, [bx, by]] = column(left, 10, spalled, MAGENTA);
    // Rust swells, so cracks run from the other bar to the face.
    for (const steps of [[[-9, -9], [-17, -16], [-20, -26]], [[12, -6], [20, -14], [30.5, -17]], [[-14, 6], [-30, 10], [-44, 5], [-58, 9]]]) board.stroke([[bx, by], ...steps.map(([dx, dy]) => [bx + dx, by + dy])], 3.4, { color: MAGENTA });
    const middle = right + width / 2;
    column(right, 44, [[right, top], [right + width, top]], INK, ([x, y]) => Math.abs(x - middle) < 44 && Math.abs(y - top - 66) < 20);
    // The same damp air goes the same way in on both.
    for (const x of [left, right]) for (const dx of [31, 76, 120, 165]) {
      drop(board, x + dx, 14, 26, SHOAL);
      arrow(board, [[x + dx, 50], [x + dx, top + 25]], 5, { color: SHOAL, size: 19 });
    }
    idea(board, [[middle, top + 22], [middle, top + 42]], { size: 13 });
    idea(board, [[middle, top + 22], [middle, top + 3]], { size: 13 });
    board.text('cover', middle, top + 76, 25, { cut: 'bold', color: MAGENTA, anchor: 'middle' });
  },
};

const rules = {
  title: 'Margins and a height limit draw an invisible box; the building stands inside it',
  draw(board) {
    const [e0, e1, top] = [128, 374, 34];
    ground(board, 252);
    // Building, clear of the envelope.
    board.stroke(blockOf(150, 70, 352, 250), B.heavy, { close: true, fill: WHITE });
    solid(board, 153, 208, 349, 249, PALE);
    for (const y of [115, 160, 206]) board.line(150, y, 352, y, B.line);
    for (const y of [84, 129, 174]) for (const x of [172, 234, 296]) board.rect(x, y, 34, 19, { fill: SHOAL, weight: B.line });
    solid(board, 172, 216, 194, 250);
    solid(board, 222, 52, 256, 70);
    // Envelope of the regulations.
    board.stroke([[e0, 249], [e0, top], [e1, top], [e1, 249]], 3.4, { color: MAGENTA, dash: '13 8' });
    for (const x of [82, 412]) solid(board, x - 4, 208, x + 4, 250);
    for (const [a, b] of [[88, e0 - 3], [e1 + 3, 406]]) {
      idea(board, [[(a + b) / 2, 194], [b, 194]], { size: 13 });
      idea(board, [[(a + b) / 2, 194], [a, 194]], { size: 13 });
    }
    // Height is measured from the ground.
    board.line(e1 + 8, top, 454, top, B.thin, { color: MAGENTA });
    idea(board, [[444, 140], [444, top + 2]], { size: 15 });
    idea(board, [[444, 140], [444, 247]], { size: 15 });
    person(board, metres(46, 249, 27), 0, 0, { pose: 'walk', height: 1.7 });
    person(board, metres(106, 249, 27), 0, 0, { pose: 'stand', height: 1.66 });
    board.text('road', 26, 280, 21, { cut: 'slope' });
  },
};

export const conditions = { lanes, light, damp, rules };
