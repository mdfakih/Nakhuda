import { describe, expect, it } from 'vitest';
import type { Stroke } from '../../src/gl/fluid';
import { swipeStroke } from '../../src/motion/swipe';

const PHONE = { width: 412, height: 839 };
const DESKTOP = { width: 1440, height: 810 };
/** Height of the name's box in CSS px on those two screens. */
const [ON_PHONE, ON_DESKTOP] = [75, 261];

/** What a straight swipe leaves at the middle of its path, once every one of its strokes has been added up. */
function middleOf(length: number, events: number, screen: typeof PHONE, name: number): { dye: number; speed: number } {
  const step = length / events;
  const strokes = Array.from({ length: events }, (_, i): [number, Stroke] => [(i + 0.5) * step - length / 2, swipeStroke({ x: i * step, y: 400 }, { x: (i + 1) * step, y: 400 }, screen, name)]);
  const reach = ([at, { radius }]: [number, Stroke]): number => Math.exp(-((at / (radius * screen.height)) ** 2));
  return { dye: strokes.reduce((sum, s) => sum + s[1].dye * reach(s), 0), speed: strokes.reduce((sum, s) => sum + s[1].force[0] * reach(s), 0) };
}

describe('swipeStroke over the name', () => {
  it('is wide enough to uncover the Urdu name, and never swallows the screen', () => {
    const at = { x: 100, y: 400 };
    const phone = swipeStroke(at, { x: 110, y: 400 }, PHONE, ON_PHONE);
    expect(phone.radius * PHONE.height).toBeGreaterThan(ON_PHONE);
    const desktop = swipeStroke(at, { x: 110, y: 400 }, DESKTOP, ON_DESKTOP);
    expect(desktop.radius).toBeGreaterThan(0.15);
    expect(desktop.radius).toBeLessThanOrEqual(0.25);
  });

  it('leaves the same blob whether a device reports few movements or many', () => {
    const [few, many] = [middleOf(360, 9, PHONE, ON_PHONE), middleOf(360, 60, PHONE, ON_PHONE)];
    expect(few.dye).toBeGreaterThan(1);
    expect(few.dye / many.dye).toBeCloseTo(1, 1);
    expect(few.speed / many.speed).toBeCloseTo(1, 1);
  });

  it('drifts the way the finger went, slowly enough to be read', () => {
    const { speed } = middleOf(360, 20, PHONE, ON_PHONE);
    expect(speed).toBeGreaterThan(10);
    expect(speed).toBeLessThan(120);
    const [x, y] = swipeStroke({ x: 200, y: 400 }, { x: 180, y: 420 }, PHONE, ON_PHONE).force;
    // The surface counts upwards, the page downwards.
    expect(x).toBeLessThan(0);
    expect(y).toBeLessThan(0);
  });

  it('runs from the last place to this one, in shares of the screen', () => {
    const { from, to } = swipeStroke({ x: 0, y: 839 }, { x: 206, y: 0 }, PHONE, ON_PHONE);
    expect(from).toEqual([0, 0]);
    expect(to).toEqual([0.5, 1]);
  });
});

describe('swipeStroke elsewhere', () => {
  it('stays a small wake that grows with speed', () => {
    const [slow, fast] = [4, 90].map((far) => swipeStroke({ x: 0, y: 0 }, { x: far, y: 0 }, DESKTOP, null)) as [Stroke, Stroke];
    expect(slow.radius).toBeLessThan(fast.radius);
    expect(fast.radius).toBeCloseTo(0.1);
    expect(fast.dye).toBe(0.55);
    expect(fast.force).toEqual([260, -0]);
  });
});
