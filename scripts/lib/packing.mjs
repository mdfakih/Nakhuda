/**
 * Packs whole numbers so that small ones take one byte. Drawings are full of small steps, and gzip does the rest.
 * src/forms/packed.ts reads the lists back in the order they were written.
 */
export class NumberWriter {
  /** @type {number[]} */
  #bytes = [];

  /** Seven bits a byte, lowest first. The top bit says that more follow. */
  #number(value) {
    let rest = value;
    while (rest > 127) {
      this.#bytes.push((rest % 128) + 128);
      rest = Math.floor(rest / 128);
    }
    this.#bytes.push(rest);
  }

  /**
   * The length, then the values. Signs go into the lowest bit, so -1 stays as short as 1.
   * @param {readonly number[]} values
   */
  list(values) {
    this.#number(values.length);
    for (const value of values) this.#number(value < 0 ? -value * 2 - 1 : value * 2);
    return this;
  }

  /**
   * Stores each value as the step from the one before it.
   * @param {readonly number[]} values
   */
  track(values) {
    return this.list(values.map((value, i) => value - (values[i - 1] ?? 0)));
  }

  bytes() {
    return Uint8Array.from(this.#bytes);
  }
}

const CELL = 100;

/**
 * Orders lines so that each begins near the end of the one before, turning lines round where that helps.
 * Steps between lines then stay as short as steps along them.
 * @template {{ readonly points: readonly (readonly number[])[] }} T
 * @param {readonly T[]} lines
 * @returns {T[]}
 */
export function nearestFirst(lines) {
  const cellOf = (v) => Math.floor(v / CELL);
  const ends = ({ points }) => [points[0], points.at(-1)];
  const keysOf = (line) => ends(line).map(([x, y]) => `${cellOf(x)},${cellOf(y)}`);
  const grid = new Map();
  lines.forEach((line, i) => {
    for (const key of keysOf(line)) grid.set(key, (grid.get(key) ?? new Set()).add(i));
  });
  const widest = lines.flatMap(ends).reduce((most, [x, y]) => Math.max(most, Math.abs(cellOf(x)), Math.abs(cellOf(y))), 0) * 2 + 2;

  const closest = ([x, y]) => {
    let best = { index: -1, far: Infinity, turned: false };
    // Rings of cells around here. Anything in the next ring is at least this far away.
    for (let ring = 0; ring <= widest && best.far >= (ring - 1) * CELL; ring++) {
      for (let cx = cellOf(x) - ring; cx <= cellOf(x) + ring; cx++) {
        const side = Math.abs(cx - cellOf(x)) === ring;
        for (let cy = cellOf(y) - ring; cy <= cellOf(y) + ring; cy += side ? 1 : ring * 2) {
          for (const index of grid.get(`${cx},${cy}`) ?? []) {
            ends(lines[index]).forEach(([ex, ey], end) => {
              const far = Math.hypot(ex - x, ey - y);
              if (far < best.far) best = { index, far, turned: end === 1 };
            });
          }
        }
      }
    }
    return best;
  };

  let here = [0, 0];
  return lines.map(() => {
    const { index, turned } = closest(here);
    const line = lines[index];
    for (const key of keysOf(line)) grid.get(key).delete(index);
    const points = turned ? line.points.toReversed() : line.points;
    here = points.at(-1);
    return { ...line, points };
  });
}
