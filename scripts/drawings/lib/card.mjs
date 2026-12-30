/** Shared pieces of the condition diagrams. Heavier than the stage sheets, because they are read at card size. */
import { arrow } from './plan.mjs';
import { INK, MAGENTA } from './sheet.mjs';

export const B = { ground: 7, heavy: 5, line: 2.6, thin: 1.6 };

export const metres = (ox, oy, scale) => Object.assign((x, z) => [ox + x * scale, oy - z * scale], { scale });
export const blockOf = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
export const solid = (board, x0, y0, x1, y1, color = INK) => board.fill(blockOf(x0, y0, x1, y1), color);
export const ground = (board, y, x0 = 16, x1 = 464) => board.line(x0, y, x1, y, B.ground, { cap: 'butt' });

/** The one thing the diagram wants to say is always magenta. */
export const idea = (board, points, { w = B.line, size = 14 } = {}) => arrow(board, points, w, { color: MAGENTA, size });

export const dotted = (board, points, w, color, gap = 2) => board.stroke(points, w, { color, dash: `0.1 ${w * gap}`, cap: 'round' });

export const drop = (board, x, y, size, color) => {
  const [r, h] = [size * 0.42, size];
  board.curve(`M${x} ${y}C${x + r} ${y + h * 0.5} ${x + r} ${y + h} ${x} ${y + h}C${x - r} ${y + h} ${x - r} ${y + h * 0.5} ${x} ${y}Z`, 0, { fill: color });
};
