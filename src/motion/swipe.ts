import type { Stroke } from '../gl/fluid';
import { clamp, mix } from '../gl/math';

interface Point {
  readonly x: number;
  readonly y: number;
}

/** The Urdu name is about twice as high as the box of the Latin one. One swipe should uncover it, a little off centre too. */
const NAME_REACH = 1.1;
/** Shares of the screen's height. On a wide screen the name fills most of it, and there two swipes may be needed. */
const [LEAST_REACH, MOST_REACH] = [0.1, 0.24];
/** What a whole swipe adds up to under the finger. More than 1 fills the surface, and keeps it open for longer. */
const FILL = 2.4;
/** Cells of the liquid a second. It carries the blob off, but not before it can be read. */
const DRIFT = 55;
/** The strokes of a straight swipe overlap. Laid out over this many radii they add up to one. */
const OVERLAP = Math.sqrt(Math.PI);

/**
 * One movement of a finger or pointer, in CSS px, as a stroke on the liquid. While the name is on screen (`nameHeight` is
 * the height of its box) it opens a blob that is large enough to show the Urdu. Later, with null, it is a small wake.
 */
export function swipeStroke(last: Point, now: Point, { width, height }: { readonly width: number; readonly height: number }, nameHeight: number | null): Stroke {
  const [dx, dy] = [now.x - last.x, now.y - last.y];
  const far = Math.hypot(dx, dy);
  const path = { from: [last.x / width, 1 - last.y / height], to: [now.x / width, 1 - now.y / height] } as const;
  if (nameHeight === null) {
    return {
      ...path,
      force: [clamp(dx * 5.5, -260, 260), clamp(-dy * 5.5, -260, 260)],
      dye: Math.min(0.55, 0.12 + far * 0.012),
      radius: mix(0.05, 0.1, clamp(far / 70)),
    };
  }
  const radius = clamp((nameHeight * NAME_REACH) / height, LEAST_REACH, MOST_REACH);
  // Counted by distance and not by event, so that a 60 Hz phone and a 1000 Hz mouse leave the same blob.
  const perPixel = 1 / (OVERLAP * radius * height);
  return { ...path, force: [dx * perPixel * DRIFT, -dy * perPixel * DRIFT], dye: Math.min(1, far * perPixel * FILL), radius };
}
