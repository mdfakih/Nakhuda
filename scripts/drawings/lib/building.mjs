/**
 * One imaginary building, shared by all seven sheets. Metres.
 * x runs across the plot from the north party wall, y runs back from the building line. The road is to the west.
 */
export const PLOT = { width: 7.5, depth: 18, front: 3, rear: 1.5 };
export const BUILD = { width: 7.5, depth: 13.5, wall: 0.23, thin: 0.115, court: 0.15 };
export const LEVEL = { road: 0, plinth: 0.6, floors: [0.6, 3.9, 6.9, 9.9], terrace: 12.9, parapet: 14, slab: 0.15, beam: 0.45, sill: 0.9, lintel: 2.1, chajja: 0.75 };
export const COURT = { x0: 4.27, x1: 7.27, y0: 5.145, y1: 8.145 };
export const STAIR = { x0: 0.23, x1: 2.63, y0: 5.2, y1: 9.6, landing: 1.2, tread: 0.25, risers: 9, flight: 1.1 };
export const GRID = { x: [['A', 0.115], ['B', 4.235], ['C', 7.385]], y: [['1', 0.225], ['2', 5.07], ['3', 9.68], ['4', 13.275]] };
export const COLUMN = { w: 0.23, d: 0.45 };

/** Each opening is [from, to] along the wall. type: door | window | vent | gap. */
export const WALLS = [
  { rect: [0, 0, 7.5, 0.23], along: 'x', openings: [[0.9, 3.6, 'window'], [5.1, 6.6, 'window']] },
  { rect: [0, 13.27, 7.5, 13.5], along: 'x', openings: [[1.2, 2.7, 'window'], [5.0, 6.5, 'window']] },
  { rect: [0, 0.23, 0.23, 13.27], along: 'y', openings: [] },
  { rect: [7.27, 0.23, 7.5, 13.27], along: 'y', openings: [] },
  { rect: [4.235, 0.23, 4.35, 4.845], along: 'y', openings: [[2.65, 3.55, 'door'], [3.95, 4.7, 'door']] },
  { rect: [4.35, 3.68, 7.27, 3.795], along: 'x', openings: [] },
  { rect: [4.27, 4.995, 7.27, 5.145], along: 'x', openings: [[5.5, 6.1, 'vent']] },
  { rect: [0.23, 5.05, 2.78, 5.2], along: 'x', openings: [] },
  { rect: [2.63, 5.2, 2.78, 9.6], along: 'y', openings: [[5.3, 6.3, 'door']] },
  { rect: [0.23, 9.6, 4.12, 9.75], along: 'x', openings: [[2.9, 4.05, 'gap']] },
  { rect: [4.12, 5.145, 4.27, 9.61], along: 'y', openings: [[5.6, 7.9, 'window'], [8.5, 9.4, 'door']] },
  { rect: [4.27, 8.145, 7.27, 8.295], along: 'x', openings: [[6.1, 6.7, 'vent']] },
  { rect: [5.3, 8.295, 5.415, 9.61], along: 'y', openings: [[8.5, 9.2, 'door']] },
  { rect: [5.3, 9.495, 7.27, 9.61], along: 'x', openings: [] },
  { rect: [4.12, 9.75, 4.235, 13.27], along: 'y', openings: [] },
];

/** Solid pieces of a wall once its openings are taken out. */
export function solids({ rect: [x0, y0, x1, y1], along, openings }) {
  const [from, to] = along === 'x' ? [x0, x1] : [y0, y1];
  const stops = [from, ...openings.flatMap(([a, b]) => [a, b]), to];
  const pieces = [];
  for (let i = 0; i < stops.length; i += 2) {
    if (stops[i + 1] - stops[i] < 0.005) continue;
    pieces.push(along === 'x' ? [stops[i], y0, stops[i + 1], y1] : [x0, stops[i], x1, stops[i + 1]]);
  }
  return pieces;
}

export const columns = () =>
  GRID.y.flatMap(([, y]) => GRID.x.map(([, x]) => [x - COLUMN.w / 2, y - COLUMN.d / 2, x + COLUMN.w / 2, y + COLUMN.d / 2]));
