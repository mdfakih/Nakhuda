import { smoothstep } from '../gl/math';
import { CHART, paper, type Palette } from '../theme/palette';

/** Half the height of the twilight, as a share of the screen. The shader uses the same number. */
export const DUSK_BAND = 0.32;

/**
 * How dark it is at a height on screen (0 bottom, 1 top) when the score says `night`.
 * Night rises from the ground, as the earth's own shadow does.
 */
export const nightAt = (night: number, up: number): number => smoothstep(up - DUSK_BAND, up + DUSK_BAND, night * (1 + 2 * DUSK_BAND) - DUSK_BAND);

/** The colour the canvas shows behind the page at a height on screen, for page parts that must match it. */
export function paperAt(night: number, sea: number, up: number, inks: Palette = CHART): string {
  const [r, g, b] = paper(inks, sea, nightAt(night, up));
  return `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)})`;
}
