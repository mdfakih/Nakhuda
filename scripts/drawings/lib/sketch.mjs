/** Freehand line: two passes, a slight bow, corners that overshoot. */
import { hatchLines } from './hatch.mjs';
import { INK, SHOAL, W } from './sheet.mjs';

function wander(board, a, b, { amp, over }) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const [ux, uy] = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
  const r = board.random;
  const [o0, o1] = [over * (0.3 + r()), over * (0.3 + r())];
  const total = length + o0 + o1;
  const steps = Math.max(3, Math.round(total / 30));
  const [bow, p1, p2] = [(r() - 0.5) * amp * 1.6, r() * 6.3, r() * 6.3];
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const s = -o0 + t * total;
    const off = bow * Math.sin(Math.PI * t) + amp * 0.42 * Math.sin(t * 7 + p1) + amp * 0.24 * Math.sin(t * 17 + p2);
    return [a[0] + ux * s - uy * off, a[1] + uy * s + ux * off];
  });
}

export function rough(board, points, { w = W.edge, color = INK, passes = 2, amp = 2.4, over = 7, close = false } = {}) {
  const loop = close ? [...points, points[0]] : points;
  for (let i = 1; i < loop.length; i++) {
    for (let pass = 0; pass < passes; pass++) board.soft(wander(board, loop[i - 1], loop[i], { amp: amp * (pass ? 1.5 : 1), over }), pass ? w * 0.55 : w, { color });
  }
}

/** Freehand curve through points; the second pass strays a little. */
export function flow(board, points, { w = W.edge, color = INK, passes = 2, amp = 2 } = {}) {
  for (let pass = 0; pass < passes; pass++) {
    const [p1, p2] = [board.random() * 6.3, board.random() * 6.3];
    board.soft(points.map(([x, y], i) => [x + Math.sin(i * 0.9 + p1) * amp * (0.4 + pass * 0.6), y + Math.cos(i * 0.8 + p2) * amp * (0.4 + pass * 0.6)]), pass ? w * 0.55 : w, { color });
  }
}

export const bezier = (a, b, c, d, n = 18) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const u = 1 - t;
    return [0, 1].map((k) => u ** 3 * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t ** 3 * d[k]);
  });

/** Broad marker strokes laid across a face. */
export function marker(board, ring, { angle = 60, gap = 11, w = 7, color = SHOAL } = {}) {
  for (const [a, b] of hatchLines([ring], angle, gap)) {
    const pull = () => (board.random() - 0.5) * 7;
    board.stroke([[a[0], a[1] + pull()], [b[0], b[1] + pull()]], w, { color });
  }
}

export function head(board, points, { color = INK, size = 15, w = W.profile } = {}) {
  const [p, q] = [points.at(-3), points.at(-1)];
  const a = Math.atan2(q[1] - p[1], q[0] - p[0]);
  for (const turn of [0.5, -0.45]) rough(board, [q, [q[0] - size * Math.cos(a + turn), q[1] - size * Math.sin(a + turn)]], { w, color, over: 1, amp: 1, passes: 1 });
}
