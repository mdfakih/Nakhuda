import { halfWidthAt } from './arch';
import { drawForm, randomFrom, range, type FormData, type Point, type Stroke } from './strokes';

/** Hull: bow towards +x, waterline near y = 0, z across. */
const smooth = (t: number): number => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

export const HALF_BEAM = 1.35;
export const KEEL = -0.75;
/** Rolling the hull about this height by half a turn lands its gunwales on the ground. */
export const ROLL_HEIGHT = 0.63;

const sheer = (u: number): number => 1.26 + 0.42 * (2 * u - 1) ** 2 + 0.5 * smooth((u - 0.72) / 0.28);
const beamAt = (u: number): number =>
  u < 0.45
    ? mix(0.72, HALF_BEAM, Math.sin((Math.PI / 2) * (u / 0.45)))
    : HALF_BEAM * Math.max(0, Math.cos((Math.PI / 2) * ((u - 0.45) / 0.55) ** 1.7)) ** 0.85;

/** u: stern 0 to bow 1. v: keel 0 to gunwale 1. side: -1 or 1. */
export function hullPoint(u: number, v: number, side: number): Point {
  const x = mix(-3.7 + 5.7 * u, -4 + 8.5 * u, v ** 0.85);
  const y = mix(KEEL + 0.12 * smooth((u - 0.8) / 0.2), sheer(u), v);
  const fine = 1 + 0.9 * smooth((u - 0.55) / 0.45);
  return [x, y, side * beamAt(u) * halfWidthAt(1 - v) ** fine];
}

interface HullDetail {
  readonly stations: number;
  readonly planks: number;
  readonly deck: boolean;
}

function hullStrokes({ stations, planks, deck }: HullDetail): Stroke[] {
  const strokes: Stroke[] = [];
  const across = 22;
  const along = 72;
  for (const i of range(stations)) {
    const u = 0.004 + (i / (stations - 1)) * 0.992;
    const points = [...range(across + 1).map((k) => hullPoint(u, 1 - k / across, -1)), ...range(across).map((k) => hullPoint(u, (k + 1) / across, 1))];
    strokes.push({ points, weight: i % 5 === 0 ? 1.5 : 0.8, shade: i % 5 === 0 ? 0.95 : 0.55 });
  }
  for (const side of [-1, 1]) {
    for (const i of range(planks)) {
      const v = (i + 1) / (planks + 1);
      strokes.push({ points: range(along + 1).map((k) => hullPoint(k / along, v, side)), weight: 0.7, shade: 0.5 });
    }
    for (const lift of [0, 0.045, 0.1]) {
      strokes.push({
        points: range(along + 1).map((k) => {
          const [x, y, z] = hullPoint(k / along, 1, side);
          return [x, y + lift, z * (1 + lift * 0.18)] as const;
        }),
        weight: lift === 0.1 ? 2.2 : 1.1,
        shade: 1,
      });
    }
  }
  for (const u of [0, 1]) {
    for (const nudge of [0, 0.05]) {
      strokes.push({ points: range(25).map((k) => { const [x, y, z] = hullPoint(u, k / 24, 1); return [x + (u ? nudge : -nudge), y, z] as const; }), weight: 2, shade: 1 });
    }
  }
  strokes.push({ points: range(61).map((k) => hullPoint(k / 60, 0, 1)), weight: 2.6, shade: 1 });
  strokes.push({ points: range(41).map((k) => hullPoint(0, Math.abs(k / 20 - 1), k < 20 ? -1 : 1)), weight: 1.8, shade: 1 });
  if (deck) {
    for (const i of range(26)) {
      const u = 0.05 + i * 0.032;
      const [x, y, z] = hullPoint(u, 0.86, 1);
      strokes.push({ points: [[x, y, -z], [x, y + 0.05, 0], [x, y, z]], weight: 0.8, shade: 0.55 });
    }
  }
  return strokes;
}

/** Tack (forward and low), peak (aft and high), clew (aft and low) of a lateen sail. */
const TACK: Point = [3.75, 2.3, 0.1];
const PEAK: Point = [-2.7, 7.3, -0.1];
const CLEW: Point = [-3.1, 2.35, 0.35];
const MAST_FOOT: Point = [0.35, -0.3, 0];
const MAST_HEAD: Point = [1.0, 5.6, 0];

function sailPoint(t: number, s: number): Point {
  const belly = 1.05 * Math.sin(Math.PI * Math.min(1, s * 0.94 + 0.03)) * Math.sqrt(t) * (0.35 + 0.65 * t);
  const curve = 0.32 * Math.sin(Math.PI * s) * t;
  return [
    mix(mix(TACK[0], PEAK[0], t), mix(TACK[0], CLEW[0], t), s) + curve,
    mix(mix(TACK[1], PEAK[1], t), mix(TACK[1], CLEW[1], t), s) - 0.1 * Math.sin(Math.PI * t) * s,
    mix(mix(TACK[2], PEAK[2], t), mix(TACK[2], CLEW[2], t), s) + belly,
  ];
}

function rigStrokes(): Stroke[] {
  const cloths = 46;
  const strokes: Stroke[] = range(cloths).map((i) => {
    const t = (i + 1) / cloths;
    return { points: range(27).map((k) => sailPoint(t, k / 26)), weight: i === cloths - 1 ? 1.8 : 0.75, shade: i % 6 === 5 ? 0.95 : 0.55 };
  });
  for (const s of [0.34, 0.67, 1]) {
    strokes.push({ points: range(41).map((k) => sailPoint(k / 40, s)), weight: s === 1 ? 1.7 : 0.9, shade: s === 1 ? 1 : 0.6 });
  }
  for (const offset of [-0.035, 0, 0.035]) {
    strokes.push({ points: [[MAST_FOOT[0] + offset, MAST_FOOT[1], 0], [MAST_HEAD[0] + offset, MAST_HEAD[1], 0]], weight: 1.8, shade: 1 });
    strokes.push({
      points: range(31).map((k) => {
        const t = -0.06 + (k / 30) * 1.12;
        return [mix(TACK[0], PEAK[0], t), mix(TACK[1], PEAK[1], t) + offset + 0.16 * Math.sin(Math.PI * t), mix(TACK[2], PEAK[2], t)] as const;
      }),
      weight: 1.9,
      shade: 1,
    });
  }
  const shrouds: Point[] = [hullPoint(0.32, 1, 1), hullPoint(0.4, 1, 1), hullPoint(0.32, 1, -1), hullPoint(0.4, 1, -1), hullPoint(0.04, 1, 1)];
  strokes.push(...shrouds.map((foot): Stroke => ({ points: [MAST_HEAD, foot], weight: 0.8, shade: 0.7 })));
  strokes.push({ points: [CLEW, hullPoint(0.06, 1, 1)], weight: 1, shade: 0.9, accent: true });
  return strokes;
}

function ripples(): Stroke[] {
  const random = randomFrom(11);
  return range(150).map((i) => {
    const z = -5.5 + (i / 149) * 11;
    const near = Math.abs(z) < 1.5;
    const start = -7.5 + random() * 11;
    const length = 0.7 + random() * 3.2;
    const x0 = near && start < 4.2 ? (random() < 0.5 ? -5.2 - random() * 3 : 4.4 + random() * 2) : start;
    return {
      points: range(13).map((k) => [x0 + (k / 12) * length, 0.03 * Math.sin(k * 1.1 + i), z] as const),
      weight: 0.8,
      shade: 0.35 + random() * 0.35,
    };
  });
}

/** A dhow under a lateen sail. */
export const drawBoat = (): FormData => drawForm([...hullStrokes({ stations: 34, planks: 17, deck: true }), ...rigStrokes(), ...ripples()]);

/** The bare hull, denser: the sail's lines have moved into the ribs. Rolled over by the camera rig, it is a vault. */
export const drawHull = (): FormData => drawForm(hullStrokes({ stations: 78, planks: 34, deck: false }));

