/** Isometric boxes with painter's ordering. x across the front, y back, z up; the near corner is (width, 0). */
import { INK, W } from './sheet.mjs';

const C = Math.cos(Math.PI / 6);
export function axon(ox, oy, scale, width) {
  const at = (x, y, z) => [ox + (x - width + y) * C * scale, oy - ((width - x + y) * 0.5 + z) * scale];
  return Object.assign(at, { scale });
}

/** True when box a must be drawn before box b. */
function behind(a, b) {
  if (a.z1 <= b.z0 + 1e-6) return true;
  if (b.z1 <= a.z0 + 1e-6) return false;
  if (a.x1 <= b.x0 + 1e-6) return true;
  if (b.x1 <= a.x0 + 1e-6) return false;
  return a.y0 >= b.y1 - 1e-6;
}

export function sortBoxes(boxes) {
  const left = new Set(boxes);
  const order = [];
  while (left.size) {
    const free = [...left].find((a) => [...left].every((b) => a === b || !behind(b, a) || behind(a, b))) ?? [...left][0];
    left.delete(free);
    order.push(free);
  }
  return order;
}

export function drawBox(board, at, { x0, y0, z0, x1, y1, z1, top = '#FFFFFF', front = '#FFFFFF', side = '#CFE6EC', w = W.light, color = INK }) {
  const face = (points, fill) => board.stroke(points.map((p) => at(...p)), w, { close: true, fill, color });
  face([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], front);
  face([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], side);
  face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], top);
}

export const box = (x0, y0, z0, x1, y1, z1, look = {}) => ({ x0, y0, z0, x1, y1, z1, ...look });
