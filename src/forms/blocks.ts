import { drawForm, range, type FormData, type Point, type Stroke } from './strokes';

/**
 * Diagrams of registered projects, built only from figures on the register:
 * one lit window for each unit. They show counts, not what the buildings look like.
 */
export interface Block {
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly depth: number;
  readonly floors: number;
  readonly bays: number;
  readonly floorHeight: number;
  readonly plinth: number;
  /** Bays on the lowest floor given up to the entrance. */
  readonly entrance: number;
}

export interface Pane {
  readonly centre: Point;
  readonly width: number;
  readonly height: number;
}

export interface Estate {
  readonly blocks: readonly Block[];
  readonly units: number;
}

/** 64 homes in two wings. The register does not give floors, so the grid is only a way to count. */
export const ORION: Estate = {
  units: 64,
  blocks: [
    { x: -1.3, z: 0.2, width: 1.95, depth: 1.5, floors: 8, bays: 4, floorHeight: 0.5, plinth: 0.34, entrance: 0 },
    { x: 1.3, z: -0.35, width: 1.95, depth: 1.5, floors: 8, bays: 4, floorHeight: 0.5, plinth: 0.34, entrance: 0 },
  ],
};

/** 197 units in three buildings of 8, 11 and 12 floors. The split between buildings is not on the register. */
export const ENCLAVE: Estate = {
  units: 197,
  blocks: [
    { x: -2.75, z: 0.7, width: 2.1, depth: 1.45, floors: 8, bays: 6, floorHeight: 0.4, plinth: 0.3, entrance: 0 },
    { x: 0, z: -0.5, width: 2.1, depth: 1.45, floors: 11, bays: 6, floorHeight: 0.4, plinth: 0.3, entrance: 0 },
    { x: 2.85, z: 0.35, width: 2.45, depth: 1.45, floors: 12, bays: 7, floorHeight: 0.4, plinth: 0.3, entrance: 1 },
  ],
};

export const blockHeight = (b: Block): number => b.plinth + b.floors * b.floorHeight;

/** One pane per unit, on the street face, listed floor by floor from the ground. */
export function panesOf(estate: Estate): Pane[] {
  const top = Math.max(...estate.blocks.map((b) => b.floors));
  return range(top).flatMap((floor) =>
    estate.blocks.flatMap((b) => {
      if (floor >= b.floors) return [];
      const bay = b.width / b.bays;
      const skipped = floor === 0 ? b.entrance : 0;
      const middle = Math.floor(b.bays / 2);
      return range(b.bays)
        .filter((i) => !(skipped && i === middle))
        .map((i) => ({
          centre: [b.x - b.width / 2 + (i + 0.5) * bay, b.plinth + (floor + 0.52) * b.floorHeight, b.z + b.depth / 2] as const,
          width: bay * 0.52,
          height: b.floorHeight * 0.52,
        }));
    }),
  );
}

type Face = (across: number, up: number, out?: number) => Point;

function rectangle(face: Face, x0: number, y0: number, x1: number, y1: number, weight: number, shade: number, out = 0): Stroke {
  return { points: [face(x0, y0, out), face(x1, y0, out), face(x1, y1, out), face(x0, y1, out), face(x0, y0, out)], weight, shade };
}

function windowStrokes(face: Face, cx: number, cy: number, w: number, h: number, balcony: boolean): Stroke[] {
  const [l, r, b, t] = [cx - w / 2, cx + w / 2, cy - h / 2, cy + h / 2];
  const strokes: Stroke[] = [
    rectangle(face, l, b, r, t, 1.1, 0.95),
    { points: [face(cx, b), face(cx, t)], weight: 0.7, shade: 0.7 },
    // Chajja: the projecting shade over the opening.
    { points: [face(l - w * 0.16, t + 0.035), face(l - w * 0.16, t + 0.02, 0.1), face(r + w * 0.16, t + 0.02, 0.1), face(r + w * 0.16, t + 0.035)], weight: 1.1, shade: 0.95 },
  ];
  if (!balcony) return [...strokes, { points: [face(l - w * 0.1, b - 0.015, 0.02), face(r + w * 0.1, b - 0.015, 0.02)], weight: 1.1, shade: 0.8 }];
  const [bl, br, deck, rail] = [l - w * 0.22, r + w * 0.22, b - 0.035, b + h * 0.42];
  strokes.push(
    { points: [face(bl, deck), face(bl, deck, 0.17), face(br, deck, 0.17), face(br, deck)], weight: 1.4, shade: 1 },
    { points: [face(bl, rail), face(bl, rail, 0.17), face(br, rail, 0.17), face(br, rail)], weight: 1, shade: 0.9 },
  );
  for (const k of range(9)) {
    const x = bl + (k / 8) * (br - bl);
    strokes.push({ points: [face(x, deck, 0.17), face(x, rail, 0.17)], weight: 0.6, shade: 0.7 });
  }
  return strokes;
}

function blockStrokes(b: Block): Stroke[] {
  const height = blockHeight(b);
  const [hw, hd] = [b.width / 2, b.depth / 2];
  const front: Face = (x, y, o = 0) => [b.x + x, y, b.z + hd + o];
  const back: Face = (x, y, o = 0) => [b.x - x, y, b.z - hd - o];
  const right: Face = (x, y, o = 0) => [b.x + hw + o, y, b.z - x];
  const left: Face = (x, y, o = 0) => [b.x - hw - o, y, b.z + x];
  const strokes: Stroke[] = [];
  for (const [face, w] of [[front, hw], [back, hw], [right, hd], [left, hd]] as const) {
    strokes.push(rectangle(face, -w, 0, w, height, 2, 1), rectangle(face, -w, height, w, height + 0.2, 1.6, 1));
    strokes.push({ points: [face(-w, b.plinth), face(w, b.plinth)], weight: 1.6, shade: 1 });
    for (const f of range(b.floors - 1)) {
      const y = b.plinth + (f + 1) * b.floorHeight;
      strokes.push({ points: [face(-w, y), face(w, y)], weight: 0.9, shade: 0.7 });
      strokes.push({ points: [face(-w, y - 0.03), face(w, y - 0.03)], weight: 0.6, shade: 0.45 });
    }
  }
  const bay = b.width / b.bays;
  for (const f of range(b.floors)) {
    const y = b.plinth + (f + 0.52) * b.floorHeight;
    for (const i of range(b.bays)) {
      const x = -hw + (i + 0.5) * bay;
      if (f === 0 && b.entrance && i === Math.floor(b.bays / 2)) continue;
      strokes.push(...windowStrokes(front, x, y, bay * 0.52, b.floorHeight * 0.52, (i + f) % 2 === 0));
      strokes.push(...windowStrokes(back, x, y, bay * 0.46, b.floorHeight * 0.46, false));
    }
    for (const x of [-hd * 0.45, hd * 0.45]) {
      strokes.push(...windowStrokes(right, x, y, 0.2, b.floorHeight * 0.46, false), ...windowStrokes(left, x, y, 0.2, b.floorHeight * 0.46, false));
    }
  }
  // Engraver's shade: close courses on the side turned from the light.
  const courses = Math.round(height / 0.045);
  for (const i of range(courses)) {
    const y = ((i + 0.5) / courses) * height;
    strokes.push({ points: [right(-hd, y), right(hd, y)], weight: 0.6, shade: 0.42 });
    if (i % 3 === 0) strokes.push({ points: [left(-hd, y), left(hd, y)], weight: 0.5, shade: 0.28 });
  }
  // Roof: parapet inner edge, water tank, stair head.
  const y = height + 0.2;
  const roof = (x0: number, z0: number, x1: number, z1: number, lift: number): Stroke => ({
    points: [[b.x + x0, lift, b.z + z0], [b.x + x1, lift, b.z + z0], [b.x + x1, lift, b.z + z1], [b.x + x0, lift, b.z + z1], [b.x + x0, lift, b.z + z0]],
    weight: 1.3,
    shade: 0.95,
  });
  strokes.push(roof(-hw + 0.07, -hd + 0.07, hw - 0.07, hd - 0.07, y));
  for (const [cx, cz, s, h] of [[-0.35, -0.15, 0.26, 0.42], [0.42, 0.1, 0.16, 0.3]] as const) {
    strokes.push(roof(cx - s, cz - s, cx + s, cz + s, y + h), roof(cx - s, cz - s, cx + s, cz + s, y));
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      strokes.push({ points: [[b.x + cx + sx * s, y, b.z + cz + sz * s], [b.x + cx + sx * s, y + h, b.z + cz + sz * s]], weight: 1.3, shade: 0.95 });
    }
  }
  return strokes;
}

function groundStrokes(estate: Estate, reach: number): Stroke[] {
  const strokes: Stroke[] = [];
  // Cast shadow, hatched away from the light, then plot lines around the group.
  for (const b of estate.blocks) {
    const height = blockHeight(b);
    const lines = 44;
    for (const i of range(lines)) {
      const z = b.z - b.depth / 2 + (i / (lines - 1)) * b.depth;
      const start = b.x + b.width / 2;
      strokes.push({ points: [[start, 0, z], [start + height * 0.42, 0, z - height * 0.2]], weight: 0.6, shade: 0.4 });
    }
  }
  for (const i of range(5)) {
    const r = reach + i * 0.32;
    strokes.push({ points: range(97).map((k) => { const a = (k / 96) * Math.PI * 2; return [Math.cos(a) * r * 1.25, 0, Math.sin(a) * r * 0.72] as const; }), weight: i ? 0.7 : 1.4, shade: i ? 0.42 - i * 0.06 : 0.85, accent: i === 0 });
  }
  return strokes;
}

const drawEstate = (estate: Estate, reach: number): FormData => drawForm([...estate.blocks.flatMap(blockStrokes), ...groundStrokes(estate, reach)]);

export const drawOrion = (): FormData => drawEstate(ORION, 3.3);
export const drawEnclave = (): FormData => drawEstate(ENCLAVE, 4.5);
