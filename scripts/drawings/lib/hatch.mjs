/** Pure helpers for hatching, stippling and repeatable randomness. */

export function rng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Parallel lines clipped to rings with the even-odd rule, so holes work. */
export function hatchLines(rings, angle, gap, offset = 0) {
  const a = (angle * Math.PI) / 180;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const turn = ([x, y]) => [x * c + y * s, -x * s + y * c];
  const back = ([x, y]) => [x * c - y * s, x * s + y * c];
  const turned = rings.map((r) => r.map(turn));
  const ys = turned.flat().map((p) => p[1]);
  const [low, high] = [Math.min(...ys), Math.max(...ys)];
  const lines = [];
  for (let y = Math.ceil((low - offset) / gap) * gap + offset; y <= high; y += gap) {
    const cuts = [];
    for (const ring of turned) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [p, q] = [ring[j], ring[i]];
        if (p[1] <= y === q[1] <= y) continue;
        cuts.push(p[0] + ((y - p[1]) / (q[1] - p[1])) * (q[0] - p[0]));
      }
    }
    cuts.sort((m, k) => m - k);
    for (let i = 0; i + 1 < cuts.length; i += 2) if (cuts[i + 1] - cuts[i] > 0.4) lines.push([back([cuts[i], y]), back([cuts[i + 1], y])]);
  }
  return lines;
}

export function contains(ring, [x, y]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [p, q] = [ring[j], ring[i]];
    if (p[1] > y !== q[1] > y && x < p[0] + ((y - p[1]) / (q[1] - p[1])) * (q[0] - p[0])) inside = !inside;
  }
  return inside;
}

/** Evenly jittered points inside a ring. */
export function scatter(ring, gap, random) {
  const xs = ring.map((p) => p[0]);
  const ys = ring.map((p) => p[1]);
  const points = [];
  for (let y = Math.min(...ys) + gap / 2; y < Math.max(...ys); y += gap) {
    for (let x = Math.min(...xs) + gap / 2; x < Math.max(...xs); x += gap) {
      const p = [x + (random() - 0.5) * gap * 0.8, y + (random() - 0.5) * gap * 0.8];
      if (contains(ring, p)) points.push(p);
    }
  }
  return points;
}

/** Concrete convention: small stones and dots. */
export function concrete(board, ring, { gap = 13, size = 4.2, color = '#0B2A33', w = 0.8, dot = 1.7, skip = () => false } = {}) {
  const points = scatter(ring, gap, board.random).filter((p) => !skip(p));
  const dots = points.filter((_, i) => i % 3);
  for (const [x, y] of dots) board.line(x, y, x + 0.1, y, dot, { color });
  for (const [x, y] of points.filter((_, i) => i % 3 === 0)) {
    const turn = board.random() * 6.3;
    board.stroke([0, 2.2, 4.1].map((a) => [x + Math.cos(a + turn) * size * 0.62, y + Math.sin(a + turn) * size * 0.62]), w, { close: true, color });
  }
}
