import { smoothstep } from '../gl/math';

/** Half the height of the twilight, as a share of the screen. The shader uses the same number. */
export const DUSK_BAND = 0.32;

/**
 * How dark it is at a height on screen (0 bottom, 1 top) when the score says `night`.
 * Night rises from the ground, as the earth's own shadow does.
 */
export const nightAt = (night: number, up: number): number => smoothstep(up - DUSK_BAND, up + DUSK_BAND, night * (1 + 2 * DUSK_BAND) - DUSK_BAND);

type Colour = readonly [number, number, number];
const BUFF: Colour = [240, 215, 136];
const SHOAL: Colour = [140, 198, 214];
const MAGENTA: Colour = [181, 19, 95];
const NIGHT: Colour = [9, 36, 45];
const blend = (a: Colour, b: Colour, t: number): Colour => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** The colour the canvas shows behind the page at a height on screen, for page parts that must match it. */
export function paperAt(night: number, sea: number, up: number): string {
  const n = nightAt(night, up);
  const day = blend(BUFF, SHOAL, sea);
  const [r, g, b] = blend(blend(day, blend(day, MAGENTA, 0.5), smoothstep(0, 0.52, n)), NIGHT, smoothstep(0.3, 1, n));
  return `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)})`;
}
