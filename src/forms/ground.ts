import { drawForm, range, type FormData, type Stroke } from './strokes';

const hump = (x: number, z: number): number => 0.55 * Math.exp(-((x - 5) ** 2 + (z + 9) ** 2) / 26) + 0.4 * Math.exp(-((x + 7) ** 2 + (z + 14) ** 2) / 34);

/** A survey of open ground: a metre grid laid over gentle land, with two crossing sight lines in magenta. */
export function drawSurvey(): FormData {
  const strokes: Stroke[] = [];
  for (const i of range(65)) {
    const x = -16 + i * 0.5;
    strokes.push({ points: range(77).map((k) => { const z = 5 - k * 0.5; return [x, hump(x, z), z] as const; }), weight: i % 4 === 0 ? 1.1 : 0.6, shade: i % 4 === 0 ? 0.6 : 0.3 });
  }
  for (const i of range(77)) {
    const z = 5 - i * 0.5;
    strokes.push({ points: range(65).map((k) => { const x = -16 + k * 0.5; return [x, hump(x, z), z] as const; }), weight: i % 4 === 0 ? 1.1 : 0.6, shade: i % 4 === 0 ? 0.6 : 0.3 });
  }
  for (const [x0, z0, x1, z1] of [[-9, 4, 6, -30], [12, 2, -9, -26]] as const) {
    strokes.push({ points: range(61).map((k) => { const t = k / 60; const x = x0 + (x1 - x0) * t; const z = z0 + (z1 - z0) * t; return [x, hump(x, z) + 0.01, z] as const; }), weight: 1.5, shade: 0.9, accent: true });
  }
  return drawForm(strokes, (x, _y, z) => [x, z]);
}

/** Still water, or warp threads on a loom. The shader moves them. */
export function drawSea(): FormData {
  const lines = 300;
  const strokes = range(lines).map((i): Stroke => {
    const t = i / (lines - 1);
    const z = 6 - 32 * t ** 1.35;
    return { points: range(91).map((k) => [-20 + (k / 90) * 40, 0, z] as const), weight: 0.8, shade: 0.34 + 0.3 * ((i * 7) % 5) / 4 };
  });
  return drawForm(strokes, (x, _y, z) => [x, z]);
}
