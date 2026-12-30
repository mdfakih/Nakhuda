/**
 * A form is a drawing made of exactly SEGMENTS short lines.
 * Every form on the site uses the same count, so any drawing can turn into any other.
 */
export const SEGMENTS = 32768;
export const TEXTURE_WIDTH = 256;
export const TEXTURE_HEIGHT = SEGMENTS / TEXTURE_WIDTH;

export type Point = readonly [number, number, number];

export interface Stroke {
  readonly points: readonly Point[];
  /** Line width in CSS pixels at normal viewing distance. */
  readonly weight: number;
  /** Ink strength, 0 to 1. */
  readonly shade: number;
  /** Magenta annotation instead of ink. */
  readonly accent?: boolean;
}

/** a: start xyz + weight. b: end xyz + shade (shade + 2 marks an accent line). */
export interface FormData {
  readonly a: Float32Array;
  readonly b: Float32Array;
}

export type OrderKey = (x: number, y: number, z: number) => readonly [column: number, row: number];

interface Chord {
  readonly from: Point;
  readonly to: Point;
  readonly length: number;
  readonly weight: number;
  readonly shade: number;
}

const distance = (p: Point, q: Point): number => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

function toChords(strokes: readonly Stroke[]): Chord[] {
  const chords: Chord[] = [];
  for (const stroke of strokes) {
    for (let i = 1; i < stroke.points.length; i++) {
      const from = stroke.points[i - 1]!;
      const to = stroke.points[i]!;
      chords.push({ from, to, length: distance(from, to), weight: stroke.weight, shade: stroke.shade + (stroke.accent ? 2 : 0) });
    }
  }
  return chords;
}

/** How many pieces each chord is cut into, so that the pieces add up to `count` and are close to equal length. */
export function shareSegments(lengths: readonly number[], count: number): Uint32Array {
  if (lengths.length === 0 || lengths.length > count) {
    throw new RangeError(`Cannot share ${count} segments between ${lengths.length} chords`);
  }
  const total = lengths.reduce((sum, l) => sum + l, 0) || 1;
  const spare = count - lengths.length;
  const shares = Uint32Array.from(lengths, (l) => 1 + Math.floor((l / total) * spare));
  let missing = count - shares.reduce((sum, n) => sum + n, 0);
  const longestPieces = lengths.map((_, i) => i).sort((i, j) => lengths[j]! / shares[j]! - lengths[i]! / shares[i]!);
  for (let i = 0; missing > 0; i = (i + 1) % longestPieces.length, missing--) {
    shares[longestPieces[i]!]!++;
  }
  return shares;
}

/**
 * Orders pieces on a coarse grid: columns first, then rows. Two forms ordered the same way
 * pair near with near, so lines travel in streams when one form becomes the next.
 */
export function gridOrder(columns: Float32Array, rows: Float32Array, columnCount = 128): Uint32Array {
  const count = columns.length;
  const order = Uint32Array.from({ length: count }, (_, i) => i).sort((i, j) => columns[i]! - columns[j]!);
  const perColumn = Math.ceil(count / columnCount);
  for (let start = 0; start < count; start += perColumn) {
    order.subarray(start, Math.min(count, start + perColumn)).sort((i, j) => rows[i]! - rows[j]!);
  }
  return order;
}

export function drawForm(strokes: readonly Stroke[], orderBy: OrderKey = (x, y) => [x, y]): FormData {
  const chords = toChords(strokes);
  // One bad number would pull every segment onto the first stroke.
  if (!chords.every((c) => Number.isFinite(c.length))) throw new RangeError('A stroke has a coordinate that is not a number');
  const shares = shareSegments(chords.map((c) => c.length), SEGMENTS);
  const a = new Float32Array(SEGMENTS * 4);
  const b = new Float32Array(SEGMENTS * 4);
  const columns = new Float32Array(SEGMENTS);
  const rows = new Float32Array(SEGMENTS);
  let n = 0;
  chords.forEach((chord, c) => {
    const share = shares[c]!;
    for (let k = 0; k < share; k++, n++) {
      const t0 = k / share;
      const t1 = (k + 1) / share;
      for (let axis = 0; axis < 3; axis++) {
        a[n * 4 + axis] = mix(chord.from[axis]!, chord.to[axis]!, t0);
        b[n * 4 + axis] = mix(chord.from[axis]!, chord.to[axis]!, t1);
      }
      a[n * 4 + 3] = chord.weight;
      b[n * 4 + 3] = chord.shade;
      const [column, row] = orderBy(a[n * 4]!, a[n * 4 + 1]!, a[n * 4 + 2]!);
      columns[n] = column;
      rows[n] = row;
    }
  });
  return reorder({ a, b }, gridOrder(columns, rows));
}

function reorder(form: FormData, order: Uint32Array): FormData {
  const a = new Float32Array(form.a.length);
  const b = new Float32Array(form.b.length);
  order.forEach((from, to) => {
    a.set(form.a.subarray(from * 4, from * 4 + 4), to * 4);
    b.set(form.b.subarray(from * 4, from * 4 + 4), to * 4);
  });
  return { a, b };
}

/** Small deterministic generator: the same drawing on every visit and in every test. */
export function randomFrom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const range = (count: number): number[] => Array.from({ length: count }, (_, i) => i);
