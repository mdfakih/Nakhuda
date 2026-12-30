/** Build-time helpers for water: outlines from map data, and the triangles that fill them. Pure functions, no I/O. */
import earcut from 'earcut';

/** Joins the open outer ways of a multipolygon into closed rings. */
export function joinRings(lines) {
  const pool = lines.map((l) => [...l]);
  const same = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.5;
  const rings = [];
  while (pool.length) {
    const ring = pool.pop();
    for (let grown = true; grown && !same(ring[0], ring.at(-1)); ) {
      grown = false;
      for (let i = 0; i < pool.length; i++) {
        const other = pool[i];
        if (same(ring.at(-1), other[0])) ring.push(...other.slice(1));
        else if (same(ring.at(-1), other.at(-1))) ring.push(...other.reverse().slice(1));
        else continue;
        pool.splice(i, 1);
        grown = true;
        break;
      }
    }
    rings.push(ring);
  }
  return rings;
}

export const ringArea = (r) => Math.abs(r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;

/** The outline of a band along a line, `half` to each side. */
export function ribbon(line, half) {
  const side = (sign) => line.map((p, i) => {
    const a = line[Math.max(0, i - 1)];
    const b = line[Math.min(line.length - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [p[0] + (sign * half * (a[1] - b[1])) / l, p[1] + (sign * half * (b[0] - a[0])) / l];
  });
  return [...side(1), ...side(-1).reverse()];
}

function holds(ring, [x, y]) {
  let within = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [[ax, ay], [bx, by]] = [ring[j], ring[i]];
    if (ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) within = !within;
  }
  return within;
}

/** Fills outlines, leaving the ones that lie inside another (islands) open. Returns points and three point numbers per triangle. */
export function triangulate(outlines) {
  const parents = outlines.map((ring) => outlines.filter((other) => other !== ring && holds(other, ring[0])));
  const points = [];
  const triangles = [];
  outlines.forEach((ring, i) => {
    if (parents[i].length % 2) return;
    const islands = outlines.filter((_, k) => parents[k].length === parents[i].length + 1 && parents[k].includes(ring));
    const starts = islands.map((_, k) => [ring, ...islands.slice(0, k)].reduce((n, r) => n + r.length, 0));
    const base = points.length;
    points.push(...[ring, ...islands].flat());
    triangles.push(...earcut([ring, ...islands].flat(2), starts).map((n) => n + base));
  });
  return { points, triangles };
}
