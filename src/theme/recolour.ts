import { WHITE, contrast, shade, type Rgb } from './colour';
import { CHART, type Palette } from './palette';

/**
 * The still map and the drawings are pictures, printed in the original inks. One affine step through colour space turns those
 * inks into others, and the soft edges between two inks into the soft edges between the new ones.
 * Each row makes one channel: how much red, green and blue go into it, and what is added, all for channels from 0 to 1.
 */
type Row = readonly [red: number, green: number, blue: number, add: number];
export type Affine = readonly [Row, Row, Row];

interface Anchor {
  readonly from: Rgb;
  readonly to: Rgb;
  /** How much it matters that this colour is met. Four can be met exactly, more only roughly. */
  readonly weight: number;
}

const EXACT = 10_000;

/** Solves m x = v for a 4 by 4 matrix, by elimination. */
function solve(m: readonly (readonly number[])[], v: readonly number[]): Row {
  const rows = m.map((row, i) => [...row, v[i]!]);
  for (let column = 0; column < 4; column++) {
    const best = rows.slice(column).reduce((most, row, i) => (Math.abs(row[column]!) > Math.abs(rows[most]![column]!) ? column + i : most), column);
    [rows[column], rows[best]] = [rows[best]!, rows[column]!];
    const pivot = rows[column]!;
    if (Math.abs(pivot[column]!) < 1e-9) throw new RangeError('Recolouring needs four independent colours');
    rows.forEach((row, i) => {
      if (i === column) return;
      const share = row[column]! / pivot[column]!;
      rows[i] = row.map((value, k) => value - share * pivot[k]!);
    });
  }
  return rows.map((row, i) => row[4]! / row[i]!) as unknown as Row;
}

/** Weighted least squares over all anchors. */
function affine(anchors: readonly Anchor[]): Affine {
  const points = anchors.map(({ from, to, weight }) => ({ at: [from[0] / 255, from[1] / 255, from[2] / 255, 1], to, weight }));
  const square = [0, 1, 2, 3].map((i) => [0, 1, 2, 3].map((k) => points.reduce((sum, { at, weight }) => sum + weight * at[i]! * at[k]!, 0)));
  const row = (channel: 0 | 1 | 2): Row =>
    solve(square, [0, 1, 2, 3].map((i) => points.reduce((sum, { at, to, weight }) => sum + (weight * at[i]! * to[channel]) / 255, 0)));
  return [row(0), row(1), row(2)];
}

/** For the town map behind the name: it lies next to plain land, so its colours have to be met exactly. */
export const mapRecolour = (to: Palette, from: Palette = CHART): Affine =>
  affine([
    { from: from.land, to: to.land, weight: 1 },
    { from: from.water, to: to.water, weight: 1 },
    { from: from.ink, to: to.dayText, weight: 1 },
    { from: from.mark, to: to.dayMark, weight: 1 },
  ]);

/** For drawings on white sheets and cards. White and ink are met, the three colours as nearly as they can be. */
export const sheetRecolour = (to: Palette, from: Palette = CHART): Affine =>
  affine([
    { from: WHITE, to: WHITE, weight: EXACT },
    { from: from.ink, to: to.ink, weight: EXACT },
    { from: from.water, to: shade(to.water, 'lighter', (water) => contrast(water, to.ink) >= 4), weight: 3 },
    { from: from.mark, to: to.mark, weight: 3 },
    { from: from.land, to: to.leaf, weight: 1 },
  ]);

/** For the `values` of an SVG feColorMatrix. */
export const matrixValues = (matrix: Affine): string =>
  [...matrix.map(([r, g, b, add]) => [r, g, b, 0, add]), [0, 0, 0, 1, 0]].map((row) => row.map((v) => Number(v.toFixed(5))).join(' ')).join(' ');
