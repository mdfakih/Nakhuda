/** Drafting moves in metres. A view maps building metres to sheet units. */
import { INK, W } from './sheet.mjs';

export function view(ox, oy, scale, axes = 'plan') {
  // 'plan' turns the plot so that the road lies left and north points up; 'plain' keeps x right, y up.
  const map = axes === 'plan' ? (x, y) => [ox + y * scale, oy + x * scale] : (x, y) => [ox + x * scale, oy - y * scale];
  return Object.assign(map, { scale });
}

export const quad = (at, x0, y0, x1, y1) => [at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)];

export function drafter(board, at) {
  const shape = (points) => points.map(([x, y]) => at(x, y));
  const api = {
    at,
    box: (x0, y0, x1, y1, w = W.light, options = {}) => board.stroke(quad(at, x0, y0, x1, y1), w, { close: true, ...options }),
    solid: (x0, y0, x1, y1, color = INK, opacity) => board.fill(quad(at, x0, y0, x1, y1), color, opacity),
    line: (x0, y0, x1, y1, w = W.light, options = {}) => board.stroke([at(x0, y0), at(x1, y1)], w, options),
    path: (points, w = W.light, options = {}) => board.stroke(shape(points), w, options),
    area: (points, color, opacity) => board.fill(shape(points), color, opacity),
    circle: (x, y, r, options = {}) => board.circle(...at(x, y), r * at.scale, options),
    arc(cx, cy, r, from, to, w = W.light, options = {}) {
      const steps = Math.max(6, Math.round(Math.abs(to - from) / 7));
      const points = Array.from({ length: steps + 1 }, (_, i) => {
        const a = ((from + ((to - from) * i) / steps) * Math.PI) / 180;
        return at(cx + r * Math.cos(a), cy + r * Math.sin(a));
      });
      return board.stroke(points, w, options);
    },
    text: (string, x, y, size, options) => board.text(string, ...at(x, y), size, options),
    rounded(x0, y0, x1, y1, r, w = W.light, options = {}) {
      const corner = (cx, cy, from) => Array.from({ length: 5 }, (_, i) => { const a = ((from + i * 22.5) * Math.PI) / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
      const points = [...corner(x1 - r, y1 - r, 0), ...corner(x0 + r, y1 - r, 90), ...corner(x0 + r, y0 + r, 180), ...corner(x1 - r, y0 + r, 270)];
      return board.stroke(shape(points), w, { close: true, ...options });
    },
    /** Leaf and swing. hinge point, unit vector to the latch, unit vector of the open leaf. */
    door([hx, hy], [cx, cy], [ox, oy], width) {
      const t = 0.045;
      const leaf = [[hx, hy], [hx + ox * width, hy + oy * width], [hx + ox * width + cx * t, hy + oy * width + cy * t], [hx + cx * t, hy + cy * t]];
      const from = (Math.atan2(oy, ox) * 180) / Math.PI;
      let to = (Math.atan2(cy, cx) * 180) / Math.PI;
      if (to - from > 180) to -= 360;
      if (from - to > 180) to += 360;
      api.arc(hx, hy, width, from, to, W.hair);
      return api.path(leaf, W.edge, { close: true, fill: '#FFFFFF' });
    },
  };
  return api;
}

/**
 * One dimension string. stops: metre values; axis: 'h' or 'v'; position: the fixed sheet coordinate.
 * Rooms are written on the near side, wall thicknesses small on the far side.
 */
export function dimensions(board, stops, toSheet, axis, position, { from, side = -1, size = 17, small = 0.3 } = {}) {
  const at = (v) => (axis === 'h' ? [toSheet(v), position] : [position, toSheet(v)]);
  const across = (p, d) => (axis === 'h' ? [p[0], p[1] + d] : [p[0] + d, p[1]]);
  board.stroke([at(stops[0]), at(stops.at(-1))], W.hair);
  for (const stop of stops) {
    const p = at(stop);
    if (from !== undefined) {
      const base = axis === 'h' ? [p[0], from] : [from, p[1]];
      board.stroke([base, across(p, side * 7)], 0.6);
    }
    board.line(p[0] - 5, p[1] + 5, p[0] + 5, p[1] - 5, W.edge);
  }
  for (let i = 1; i < stops.length; i++) {
    const span = stops[i] - stops[i - 1];
    const thin = span < small;
    const [a, b] = [at(stops[i - 1]), at(stops[i])];
    const middle = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const label = String(Math.round(span * 1000));
    const letter = thin ? size * 0.7 : size;
    const reach = thin ? 9 : 6;
    // Wall thicknesses do not fit between their ticks, so they turn to run away from the string.
    if (axis === 'h' && thin) board.text(label, middle[0] + letter * 0.36, middle[1] + side * reach, letter, { anchor: side < 0 ? 'start' : 'end', rotate: -90 });
    else if (axis === 'h') board.text(label, middle[0], middle[1] + (side < 0 ? -reach : letter + 2), letter, { anchor: 'middle' });
    else board.text(label, middle[0] + (side < 0 ? -reach : letter), middle[1], letter, { anchor: 'middle', rotate: -90 });
  }
}

export function gridBubble(board, label, x, y, r = 15) {
  board.circle(x, y, r, { fill: '#FFFFFF', weight: W.light });
  board.text(label, x, y + 6.2, 18, { anchor: 'middle' });
}

export function northArrow(board, x, y, r = 32) {
  board.circle(x, y, r, { weight: W.light });
  board.fill([[x, y - r], [x + r * 0.34, y + r * 0.62], [x, y + r * 0.36]], INK);
  board.stroke([[x, y - r], [x - r * 0.34, y + r * 0.62], [x, y + r * 0.36]], W.light, { close: true });
  board.text('N', x, y - r - 7, 19, { anchor: 'middle', cut: 'bold' });
}

/** Alternating scale bar with its figures. */
export function scaleBar(board, x, y, unitsPerMetre, stops) {
  stops.slice(1).forEach((stop, i) => {
    const x0 = x + stops[i] * unitsPerMetre;
    board.rect(x0, y, (stop - stops[i]) * unitsPerMetre, 9, { fill: i % 2 ? '#FFFFFF' : INK, weight: W.light });
  });
  stops.forEach((stop, i) => board.text(i === stops.length - 1 ? `${stop} m` : String(stop), x + stop * unitsPerMetre, y - 7, 15, { anchor: 'middle' }));
}

export function arrow(board, points, w = W.light, { color = INK, size = 9 } = {}) {
  const [p, q] = points.slice(-2);
  const a = Math.atan2(q[1] - p[1], q[0] - p[0]);
  // The shaft stops inside the head, so a heavy line keeps a sharp point.
  const back = Math.min(size * 0.7, Math.hypot(q[0] - p[0], q[1] - p[1]) * 0.9);
  board.stroke([...points.slice(0, -1), [q[0] - back * Math.cos(a), q[1] - back * Math.sin(a)]], w, { color });
  const wing = (turn) => [q[0] - size * Math.cos(a + turn), q[1] - size * Math.sin(a + turn)];
  board.fill([q, wing(0.36), wing(-0.36)], color);
}
