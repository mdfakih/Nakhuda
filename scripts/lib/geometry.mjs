/** Shared build-time geometry helpers. Pure functions, no I/O. */

/** Ramer-Douglas-Peucker. Returns the kept indices, so callers can carry per-vertex data. */
export function simplifyIndices(points, tolerance) {
  const last = points.length - 1;
  if (last < 2) return points.map((_, i) => i);
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[last] = 1;
  const stack = [[0, last]];
  const tol2 = tolerance * tolerance;
  while (stack.length) {
    const [s, e] = stack.pop();
    let worst = -1;
    let worstDistance = tol2;
    for (let i = s + 1; i < e; i++) {
      const d = pointSegmentDistance2(points[i], points[s], points[e]);
      if (d > worstDistance) {
        worst = i;
        worstDistance = d;
      }
    }
    if (worst > 0) {
      keep[worst] = 1;
      stack.push([s, worst], [worst, e]);
    }
  }
  return points.map((_, i) => i).filter((i) => keep[i]);
}

function pointSegmentDistance2(p, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2)) : 0;
  const ex = p[0] - a[0] - t * dx;
  const ey = p[1] - a[1] - t * dy;
  return ex * ex + ey * ey;
}

/** One-dimensional squared distance transform (Felzenszwalb and Huttenlocher). */
function edt1d(f, n, d, v, z) {
  let k = 0;
  v[0] = 0;
  z[0] = -Infinity;
  z[1] = Infinity;
  for (let q = 1; q < n; q++) {
    let s;
    do {
      const r = v[k];
      s = (f[q] + q * q - (f[r] + r * r)) / (2 * q - 2 * r);
    } while (s <= z[k] && --k > -1);
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    d[q] = (q - v[k]) ** 2 + f[v[k]];
  }
}

/** Distance in cells from every inside cell (mask = 1) to the nearest outside cell. */
export function insideDistance(mask, width, height) {
  const far = 1e9;
  const grid = new Float64Array(width * height);
  for (let i = 0; i < grid.length; i++) grid[i] = mask[i] ? far : 0;
  const n = Math.max(width, height);
  const f = new Float64Array(n);
  const d = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) f[y] = grid[y * width + x];
    edt1d(f, height, d, v, z);
    for (let y = 0; y < height; y++) grid[y * width + x] = d[y];
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) f[x] = grid[y * width + x];
    edt1d(f, width, d, v, z);
    for (let x = 0; x < width; x++) grid[y * width + x] = d[x];
  }
  return Float32Array.from(grid, Math.sqrt);
}

/** Marching squares. Returns polylines [[x, y], ...] in cell units for one iso level. */
export function isolines(field, width, height, level) {
  const at = (x, y) => field[y * width + x];
  const edges = new Map();
  const link = (p, q) => {
    const add = (from, to) => {
      const list = edges.get(from);
      if (list) list.push(to);
      else edges.set(from, [to]);
    };
    add(p, q);
    add(q, p);
  };
  const horizontal = (x, y) => (y * width + x) * 2;
  const vertical = (x, y) => (y * width + x) * 2 + 1;
  const position = (key) => {
    const cell = key >> 1;
    const x = cell % width;
    const y = (cell / width) | 0;
    if (key & 1) {
      const a = at(x, y);
      return [x, y + (level - a) / (at(x, y + 1) - a)];
    }
    const a = at(x, y);
    return [x + (level - a) / (at(x + 1, y) - a), y];
  };
  for (let y = 0; y < height - 1; y++) {
    for (let x = 0; x < width - 1; x++) {
      const code =
        (at(x, y) > level ? 1 : 0) |
        (at(x + 1, y) > level ? 2 : 0) |
        (at(x + 1, y + 1) > level ? 4 : 0) |
        (at(x, y + 1) > level ? 8 : 0);
      if (code === 0 || code === 15) continue;
      const top = horizontal(x, y);
      const right = vertical(x + 1, y);
      const bottom = horizontal(x, y + 1);
      const left = vertical(x, y);
      const cases = {
        1: [[left, top]], 2: [[top, right]], 3: [[left, right]], 4: [[right, bottom]],
        5: [[left, top], [right, bottom]], 6: [[top, bottom]], 7: [[left, bottom]],
        8: [[bottom, left]], 9: [[bottom, top]], 10: [[top, right], [bottom, left]],
        11: [[bottom, right]], 12: [[right, left]], 13: [[right, top]], 14: [[top, left]],
      };
      for (const [p, q] of cases[code]) link(p, q);
    }
  }
  const lines = [];
  while (edges.size) {
    const [start] = edges.keys();
    const chain = [start];
    let current = start;
    for (;;) {
      const next = edges.get(current)?.pop();
      if (next === undefined) {
        edges.delete(current);
        break;
      }
      const back = edges.get(next);
      if (back) {
        const at = back.indexOf(current);
        if (at >= 0) back.splice(at, 1);
      }
      if (!edges.get(current)?.length) edges.delete(current);
      chain.push(next);
      current = next;
      if (current === start) {
        if (!edges.get(current)?.length) edges.delete(current);
        break;
      }
    }
    if (chain.length > 2) lines.push(chain.map(position));
  }
  return lines;
}

/** Scanline fill of polygon rings (even-odd) into a mask. Points are in cell units. */
export function fillMask(rings, width, height, mask = new Uint8Array(width * height)) {
  for (let y = 0; y < height; y++) {
    const crossings = [];
    const cy = y + 0.5;
    for (const ring of rings) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [ax, ay] = ring[j];
        const [bx, by] = ring[i];
        if (ay <= cy === by <= cy) continue;
        crossings.push(ax + ((cy - ay) / (by - ay)) * (bx - ax));
      }
    }
    crossings.sort((a, b) => a - b);
    for (let i = 0; i + 1 < crossings.length; i += 2) {
      const from = Math.max(0, Math.ceil(crossings[i] - 0.5));
      const to = Math.min(width - 1, Math.floor(crossings[i + 1] - 0.5));
      for (let x = from; x <= to; x++) mask[y * width + x] = 1;
    }
  }
  return mask;
}

export const polylineLength = (line) =>
  line.reduce((sum, p, i) => (i ? sum + Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) : 0), 0);
