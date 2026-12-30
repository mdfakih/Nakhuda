import type { FormName } from '../forms/index';
import { HALF_BEAM } from '../forms/vessel';
import { clamp, mix, smoothstep } from '../gl/math';
import type { Room, Screen } from './room';
import { cut, easeIn, linear, smooth, smoother, track, trackVector, type Ease, type Key } from './track';

/**
 * The score of the voyage: what the drawing, the camera and the inks do at every scroll position.
 * It is a pure function of the scroll, so scrolling back plays everything in reverse.
 */
export type SceneName = 'hero' | 'name' | 'hull' | 'passage' | 'orion' | 'enclave' | 'stages' | 'conditions' | 'practice' | 'contact';
export type Anchor = (scene: SceneName, progress: number) => number;

export interface Gate {
  readonly x: number;
  readonly base: number;
  readonly half: number;
}

export interface Frame {
  readonly eye: readonly number[];
  readonly target: readonly number[];
  readonly fov: number;
  readonly shift: readonly [number, number];
  readonly from: FormName;
  readonly to: FormName;
  readonly morph: number;
  readonly scatter: number;
  readonly focus: number;
  readonly width: number;
  readonly fog: readonly [number, number];
  readonly travel: number;
  readonly stretch: number;
  readonly hullRoll: number;
  readonly water: number;
  readonly night: number;
  readonly sea: number;
  readonly lines: number;
  readonly pulse: number;
  readonly letters: number;
  readonly dissolve: number;
  readonly gate: Gate;
  readonly riseOrion: number;
  readonly riseEnclave: number;
  readonly litOrion: number;
  readonly litEnclave: number;
  readonly turnOrion: number;
  readonly turnEnclave: number;
  readonly page: number;
  readonly pages: number;
  readonly pour: number;
  /** 0 while the plumb bob keeps to the margin, 1 when it hangs over the town. */
  readonly landfall: number;
}

export const STAGE_COUNT = 7;
const EYE_HEIGHT = 0.95;
const degrees = Math.PI / 180;

/** Part of the screen a drawing should fill, in clip units. */
interface Region {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

interface Shot {
  readonly target: readonly [number, number, number];
  /** Degrees round from due south, and up from the ground. */
  readonly round: number;
  readonly up: number;
  readonly width: number;
  readonly height: number;
  readonly fov?: number;
  readonly region: Region;
}

/** A drawing does not touch the text around it. */
const FILL = 0.94;

const regionOf = ({ left, top, right, bottom }: Room, { width, height }: Screen): Region => ({
  x: (left + right) / width - 1,
  y: 1 - (top + bottom) / height,
  width: ((right - left) / width) * FILL,
  height: ((bottom - top) / height) * FILL,
});

/** Camera as one vector: eye, target, fov, shift x and y, focus distance. */
export function aim(shot: Shot, aspect: number): number[] {
  const fov = shot.fov ?? 34;
  const half = Math.tan((fov * degrees) / 2);
  const distance = Math.max(shot.height / (2 * half * shot.region.height), shot.width / (2 * half * aspect * shot.region.width));
  const [a, e] = [shot.round * degrees, shot.up * degrees];
  const [x, y, z] = shot.target;
  return [x + Math.sin(a) * Math.cos(e) * distance, y + Math.sin(e) * distance, z + Math.cos(a) * Math.cos(e) * distance, x, y, z, fov, shot.region.x, shot.region.y, distance];
}

export function createScore(at: Anchor, view: Screen): (scroll: number) => Frame {
  const aspect = view.width / view.height;
  const { wide, rooms } = view;
  const full: Region = { x: 0, y: 0, width: 1, height: 1 };
  const [word, boat, roof, orion, enclave] = [rooms.word, rooms.boat, rooms.roof, rooms.orion, rooms.enclave].map((room) => regionOf(room, view)) as [Region, Region, Region, Region, Region];

  const over = (y: number): number[] => [0, y, 0, 10, y, 0, 58, 0, 0, 2.3];
  const shots: Record<string, number[]> = {
    chart: aim({ target: [wide ? 0.5 : 0.1, 0, wide ? -0.5 : 0.2], round: 0, up: 60, width: wide ? 11.4 : 5.4, height: wide ? 6.2 : 5, fov: 36, region: full }, aspect),
    chartLow: aim({ target: [0.4, 0.4, -0.3], round: 0, up: 34, width: wide ? 9.5 : 5, height: 5.4, fov: 36, region: full }, aspect),
    word: aim({ target: [0, 2.14, 0], round: 0, up: 0, width: 7.3, height: 4.7, region: word }, aspect),
    boat: aim({ target: [0.35, 3.1, 0], round: -24, up: 6, width: 9.4, height: 9.2, region: boat }, aspect),
    boatNear: aim({ target: [0.2, 1.1, 0], round: -38, up: 15, width: 9, height: 5, region: roof }, aspect),
    roof: aim({ target: [0.2, 0.9, 0], round: -46, up: 9, width: 8.8, height: 4.6, region: roof }, aspect),
    door: [-7.6, 1.05, 0.9, 2, 0.98, 0, 44, 0, 0, 3.4],
    inside: [-1.2, EYE_HEIGHT, 0, 8.8, EYE_HEIGHT, 0, 58, 0, 0, 2.3],
    passage: over(EYE_HEIGHT),
    orion: aim({ target: [0, 2.15, 0], round: 26, up: 13, width: 7.2, height: 5.9, region: orion }, aspect),
    orionLate: aim({ target: [0, 2.25, 0], round: -14, up: 8, width: 6.6, height: 5.5, region: orion }, aspect),
    enclave: aim({ target: [0.05, 2.45, 0], round: -28, up: 15, width: 10.4, height: 6.6, region: enclave }, aspect),
    enclaveLate: aim({ target: [0.05, 2.5, 0], round: 16, up: 7, width: 9.8, height: 6.2, region: enclave }, aspect),
    survey: [0, 2.1, 7.5, 0, 0.9, -8, 46, 0, 0, 9],
    sea: [0, 1.7, 7.5, 0, 0.55, -9, 46, 0, 0, 8],
    town: aim({ target: [0, 0, 0.1], round: -10, up: 62, width: wide ? 6.4 : 3.4, height: wide ? 3.8 : 3.6, fov: 36, region: wide ? { x: 0.34, y: 0, width: 1, height: 1 } : { x: 0, y: 0.3, width: 1, height: 1 } }, aspect),
  };
  const fast = [...over(EYE_HEIGHT)];
  fast[6] = 84;

  const camera = trackVector([
    [at('hero', 0), shots.chart!],
    [at('hero', 0.4), shots.chart!, linear],
    [at('hero', 1), shots.chartLow!, smooth],
    [at('name', 0.3), shots.word!, smoother],
    [at('name', 0.82), shots.word!, linear],
    [at('hull', 0.18), shots.boat!, smoother],
    [at('hull', 0.36), shots.boat!, linear],
    [at('hull', 0.54), shots.boatNear!, smoother],
    [at('hull', 0.8), shots.roof!, smoother],
    [at('passage', 0.02), shots.door!, smooth],
    [at('passage', 0.16), shots.inside!, smooth],
    [at('passage', 0.24), shots.passage!, linear],
    [at('passage', 0.6), fast, smooth],
    [at('passage', 0.985), fast, linear],
    [at('passage', 0.99), shots.orion!, cut],
    [at('orion', 0.2), shots.orion!, linear],
    [at('orion', 0.8), shots.orionLate!, smooth],
    [at('enclave', 0.24), shots.enclave!, smoother],
    [at('enclave', 0.82), shots.enclaveLate!, smooth],
    [at('stages', 0.05), shots.survey!, smoother],
    [at('stages', 0.96), shots.survey!, linear],
    [at('conditions', 0.12), shots.sea!, smooth],
    [at('practice', 0.85), shots.sea!, linear],
    [at('contact', 0.85), shots.town!, smoother],
  ] satisfies Key<readonly number[]>[]);

  const morphs: readonly (readonly [FormName, FormName, number, number])[] = [
    ['city', 'word', at('hero', 0.34), at('name', 0.34)],
    ['word', 'boat', at('name', 0.76), at('hull', 0.2)],
    ['boat', 'hull', at('hull', 0.34), at('hull', 0.56)],
    ['hull', 'passage', at('hull', 0.94), at('passage', 0.2)],
    ['passage', 'orion', at('passage', 0.9), at('orion', 0.24)],
    ['orion', 'enclave', at('orion', 0.86), at('enclave', 0.28)],
    ['enclave', 'survey', at('enclave', 0.88), at('stages', 0.06)],
    ['survey', 'sea', at('stages', 0.95), at('conditions', 0.14)],
    ['sea', 'city', at('contact', 0.04), at('contact', 0.86)],
  ];
  const morphAt = (y: number): readonly [FormName, FormName, number] => {
    let held: FormName = 'city';
    for (const [from, to, start, end] of morphs) {
      if (y < start) return [held, held, 0];
      if (y < end) return [from, to, (y - start) / (end - start)];
      held = to;
    }
    return [held, held, 0];
  };

  const flat = (scene: SceneName, points: readonly (readonly [number, number, Ease?])[]): Key<number>[] => points.map(([p, v, e]) => (e ? [at(scene, p), v, e] : [at(scene, p), v]));
  const night = track([...flat('hull', [[0.86, 0]]), ...flat('passage', [[0.1, 1], [0.985, 1, linear], [0.99, 0, cut]]), ...flat('orion', [[0.34, 0, linear], [0.56, 1]]), ...flat('enclave', [[0.9, 1, linear]]), ...flat('stages', [[0.03, 0]]), ...flat('practice', [[0.92, 0, linear]]), ...flat('contact', [[0.9, 1, linear]])]);
  const sea = track([...flat('name', [[0.8, 0]]), ...flat('hull', [[0.14, 1]]), ...flat('passage', [[0.985, 1, linear], [0.99, 0, cut]]), ...flat('enclave', [[0.5, 0, linear], [0.52, 1, cut]]), ...flat('stages', [[0.965, 1, linear]]), ...flat('conditions', [[0.1, 0]])]);
  const lines = track([...flat('hero', [[0, 0.92]]), ...flat('passage', [[0.97, 1], [0.99, 0, cut]]), ...flat('orion', [[0.02, 0, linear], [0.12, 1]]), ...flat('enclave', [[0.86, 1, linear]]), ...flat('stages', [[0.06, 0.5], [0.95, 0.5, linear]]), ...flat('conditions', [[0.15, 0.62]]), ...flat('practice', [[0.5, 0.5]]), ...flat('contact', [[0.8, 1]])]);
  const scatter = track([...flat('hero', [[0, 0.55]]), ...flat('name', [[0.5, 0.8]]), ...flat('hull', [[0.3, 0.35]]), ...flat('passage', [[0.2, 0.3], [0.9, 1.1]]), ...flat('orion', [[0.8, 1.15]]), ...flat('enclave', [[0.85, 0.9]]), ...flat('contact', [[0, 0.7]])]);
  const width = track([...flat('hero', [[0, 1]]), ...flat('name', [[0.3, 1.05]]), ...flat('passage', [[0.3, 1.15]]), ...flat('orion', [[0.2, 0.86]]), ...flat('contact', [[0.8, 1.15]])]);
  const fog = trackVector([
    [at('hero', 0), [13, 18.5]],
    [at('hero', 0.7), [13, 24]],
    [at('name', 0.3), [40, 60]],
    [at('hull', 0.8), [30, 50]],
    [at('passage', 0.2), [7, 34]],
    [at('passage', 0.985), [7, 34], linear],
    [at('passage', 0.99), [60, 90], cut],
    [at('enclave', 0.9), [60, 90], linear],
    [at('stages', 0.06), [9, 30]],
    [at('practice', 0.5), [9, 28], linear],
    [at('contact', 0.8), [14, 24]],
  ]);
  const travel = track([[at('passage', 0), 0], [at('passage', 0.985), 128, easeIn]]);
  const stretch = track([...flat('passage', [[0.14, 0], [0.5, 4.2, easeIn], [0.8, 5.4, linear], [0.985, 3, linear], [0.99, 0, cut]])]);
  const hullRoll = track([...flat('hull', [[0.5, 0], [0.8, Math.PI, smoother]])]);
  const water = track([...flat('hero', [[0.3, 1], [0.85, 0]]), ...flat('contact', [[0.35, 0, linear], [0.95, 1]])]);
  const dissolve = track([...flat('hero', [[0.06, 0], [0.74, 1.45, linear]])]);
  const letters = track([...flat('hero', [[0.98, 1], [1, 0, cut]])]);
  const gateDistance = track([...flat('passage', [[0.5, 0], [0.97, 1, linear]])]);
  const riseOrion = track([...flat('orion', [[0.1, 0], [0.3, 1], [0.84, 1, linear], [0.98, 0]])]);
  const riseEnclave = track([...flat('enclave', [[0.08, 0], [0.32, 1], [0.86, 1, linear], [0.98, 0]])]);
  const litOrion = track([...flat('orion', [[0.44, 0], [0.74, 65, linear]])]);
  const litEnclave = track([...flat('enclave', [[0.3, 0], [0.68, 198, linear]])]);
  const pageRun = track([[at('stages', 0.02), -0.5], [at('stages', 0.88), STAGE_COUNT - 1 + 0.49, linear]]);
  const pages = track([...flat('enclave', [[0.93, 0]]), ...flat('stages', [[0.03, 1]])]);
  const pour = track([...flat('stages', [[0.9, 0], [0.995, 1, linear]])]);
  const landfall = track([...flat('contact', [[0.06, 0], [0.95, 1, smoother]])]);

  const gateAt = (y: number, fov: number): Gate => {
    const q = gateDistance(y);
    if (q <= 0 || y >= at('passage', 0.99)) return { x: view.width / 2, base: 0, half: 0 };
    // A real opening in the vault, coming closer: its size on screen is focal length over distance.
    const distance = 42 * (0.16 / 42) ** q;
    const scale = view.height / 2 / Math.tan((fov * degrees) / 2) / distance;
    return { x: view.width / 2, base: view.height / 2 + EYE_HEIGHT * scale, half: HALF_BEAM * scale };
  };

  return (y) => {
    const c = camera(y);
    const [from, to, morph] = morphAt(y);
    const [near = 0, far = 1] = fog(y);
    const run = pageRun(y);
    // Each sheet rests, then flies.
    const whole = Math.floor(run + 0.5);
    const page = whole + smoothstep(0.12, 0.5, run - whole + 0.0) * 0.5 - (1 - smoothstep(-0.5, -0.12, run - whole)) * 0.5;
    return {
      eye: c.slice(0, 3),
      target: c.slice(3, 6),
      fov: c[6]!,
      shift: [c[7]!, c[8]!],
      from,
      to,
      morph,
      scatter: scatter(y),
      focus: c[9]!,
      width: width(y) * view.unit,
      fog: [near, far],
      travel: travel(y),
      stretch: stretch(y),
      hullRoll: hullRoll(y),
      water: water(y),
      night: night(y),
      sea: sea(y),
      lines: lines(y),
      pulse: mix(0.25, 1, night(y)) * water(y),
      letters: letters(y),
      dissolve: dissolve(y),
      gate: gateAt(y, c[6]!),
      riseOrion: riseOrion(y),
      riseEnclave: riseEnclave(y),
      litOrion: litOrion(y),
      litEnclave: litEnclave(y),
      turnOrion: 0,
      turnEnclave: 0,
      page: clamp(page, -0.5, STAGE_COUNT - 1),
      pages: pages(y),
      pour: pour(y),
      landfall: landfall(y),
    };
  };
}
