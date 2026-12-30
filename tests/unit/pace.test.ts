import { describe, expect, it } from 'vitest';
import { FrameWatch, type Advice } from '../../src/motion/pace';

/** A pretend device: how long a frame takes when the canvas has a given share of its pixels. */
type Device = (pixels: number) => number;

interface Outcome {
  readonly advice: readonly (Advice['kind'] | 'stop')[];
  /** Share of the canvas's width and height that is left. */
  readonly scale: number;
  /** Seconds until the last piece of advice. */
  readonly after: number;
}

const LEAST = 0.4;

/** `least`: the smallest scale the canvas can have. At 1 it has no pixels to spare. `patient`: the visitor wants motion all the same. */
function run(device: Device, seconds: number, watch = new FrameWatch(), least = LEAST, patient = false): Outcome {
  let [time, scale, after] = [0, 1, 0];
  const advice: Outcome['advice'][number][] = [];
  while (time < seconds) {
    const frame = device(scale * scale);
    time += frame;
    if (watch.isHopeless(frame) && !patient) return { advice: [...advice, 'stop'], scale, after: time };
    const next = watch.next(frame, scale > least);
    if (!next) continue;
    advice.push(next.kind);
    after = time;
    if (next.kind === 'lower') scale = Math.max(least, scale * next.by);
    if (next.kind === 'restore') scale = 1;
  }
  return { advice, scale, after };
}

/** Screens show a frame every 17 ms or every 33, and nothing in between. */
const onScreen = (seconds: number): number => Math.ceil(seconds * 60 - 0.01) / 60;

describe('FrameWatch', () => {
  it('leaves a smooth page alone, at 60 frames a second or 120', () => {
    expect(run(() => 1 / 60, 20).advice).toEqual([]);
    expect(run(() => 1 / 120, 20).advice).toEqual([]);
  });

  it('forgives a rare late frame, and one long wait', () => {
    let frame = 0;
    expect(run(() => (frame++ % 13 === 0 ? 0.05 : 1 / 60), 30).advice).toEqual([]);
    frame = 0;
    expect(run(() => (frame++ === 30 ? 0.4 : 1 / 60), 10).advice).toEqual([]);
  });

  it('does not give up sharpness for one hold-up', () => {
    let frame = 0;
    expect(run(() => (frame++ % 400 < 4 ? 0.3 : 1 / 60), 60).advice).toEqual([]);
  });

  it('does not take a computer that slept for a slow one', () => {
    let frame = 0;
    expect(run(() => (frame++ % 200 === 60 ? 3600 : 1 / 60), 20_000).advice).toEqual([]);
  });

  it('finds the number of pixels that a slower graphics chip can draw in time', () => {
    const { advice, scale } = run((pixels) => onScreen(0.005 + 0.02 * pixels), 5);
    expect(new Set(advice)).toEqual(new Set(['lower']));
    expect(0.005 + 0.02 * scale * scale).toBeLessThanOrEqual(1 / 60);
    expect(scale).toBeGreaterThan(0.55);
  });

  it('takes a large step on a very slow device, and has it running within three seconds', () => {
    const { advice, scale, after } = run((pixels) => 0.004 + 0.09 * pixels, 6);
    expect(advice[0]).toBe('lower');
    expect(after).toBeLessThan(3);
    expect(0.004 + 0.09 * scale * scale).toBeLessThan(1 / 40);
  });

  it('gives the pixels back when fewer do not help: a phone saving its battery draws 30 frames a second whatever we do', () => {
    const { advice, scale } = run(() => 1 / 30, 60);
    expect(advice).toEqual(['lower', 'lower', 'restore']);
    expect(scale).toBe(1);
  });

  it('goes a second step before it gives up: a screen shows 30 frames or 60, so the first step may change nothing', () => {
    const { advice } = run((pixels) => (pixels > 0.4 ? 1 / 30 : 1 / 60), 6);
    expect(advice).toEqual(['lower', 'lower']);
  });

  it('gives them back to a computer that was only busy for a while', () => {
    let time = 0;
    const busy = (): number => {
      const frame = time > 1 && time < 3 ? 0.1 : 1 / 60;
      time += frame;
      return frame;
    };
    const { advice, scale, after } = run(busy, 60);
    expect(advice[0]).toBe('lower');
    expect(advice.at(-1)).toBe('restore');
    expect(scale).toBe(1);
    expect(after).toBeLessThan(10);
  });

  it('tries that only once: a weak graphics chip needs its few pixels for good', () => {
    const { advice, scale } = run((pixels) => onScreen(0.005 + 0.02 * pixels), 180);
    expect(advice.filter((kind) => kind === 'restore')).toHaveLength(1);
    expect(0.005 + 0.02 * scale * scale).toBeLessThanOrEqual(1 / 60);
  });

  it('does not try it where frames are only just on time', () => {
    let frame = 0;
    const { advice } = run((pixels) => (pixels > 0.6 || frame++ % 100 === 0 ? 1 / 30 : 1 / 60), 120);
    expect(advice).toContain('lower');
    expect(advice).not.toContain('restore');
  });

  it('keeps the sharp picture on a device that is slow for another reason, as long as it can be watched', () => {
    const { advice, scale } = run(() => 1 / 24, 60);
    expect(advice.at(-1)).toBe('restore');
    expect(scale).toBe(1);
  });

  it('stops where nothing helps, within five seconds', () => {
    const { advice, after } = run((pixels) => 0.2 + 0.1 * pixels, 60);
    expect(advice.at(-1)).toBe('stop');
    expect(after).toBeLessThan(5);
  });

  it('does not try for long where even the fewest pixels would be too slow', () => {
    for (const frame of [0.5, 0.9, 1.4]) {
      const { advice, after } = run(() => frame, 60);
      expect(advice.at(-1)).toBe('stop');
      expect(after).toBeLessThan(6);
    }
  });

  it('is not fooled by frames so long that they look like sleep', () => {
    expect(run(() => 3, 60).advice).toEqual(['stop']);
  });

  it('sees through a browser that hands out a slow frame and a quick one by turns', () => {
    let frame = 0;
    const { advice, after } = run(() => (frame++ % 2 === 0 ? 1.4 : 0.01), 60);
    expect(advice).toEqual(['stop']);
    expect(after).toBeLessThan(6);
  });

  it('gives a fast computer that is busy with something else a few seconds', () => {
    let time = 0;
    const busy = (): number => {
      const frame = time > 10 && time < 12.5 ? 0.45 : 1 / 60;
      time += frame;
      return frame;
    };
    expect(run(busy, 60).advice).not.toContain('stop');
  });

  it('gives them to one with few pixels to spare as well', () => {
    for (const least of [0.7, 1]) {
      let time = 0;
      const busy = (): number => {
        const frame = time > 1 && time < 4 ? 0.1 : 1 / 60;
        time += frame;
        return frame;
      };
      const { advice, scale } = run(busy, 60, new FrameWatch(), least);
      expect(advice).not.toContain('stop');
      expect(scale).toBe(1);
    }
  });

  it('stops there all the same if it goes on', () => {
    for (const least of [0.7, 1]) {
      const { advice, after } = run(() => 0.1, 60, new FrameWatch(), least);
      expect(advice.at(-1)).toBe('stop');
      expect(after).toBeLessThan(5);
    }
  });

  it('gives back pixels that bought nothing where the visitor wants motion all the same', () => {
    const { advice, scale } = run(() => 0.1, 60, new FrameWatch(), LEAST, true);
    expect(scale).toBe(1);
    expect(advice.filter((kind) => kind === 'restore')).toHaveLength(1);
  });

  it('judges a phone that starts to save its battery on its own merits, not by an earlier hold-up', () => {
    let time = 0;
    const phone = (): number => {
      const frame = time > 1 && time < 1.7 ? 0.1 : time < 4.5 ? 1 / 60 : 1 / 30;
      time += frame;
      return frame;
    };
    const { advice, scale } = run(phone, 60);
    expect(advice[0]).toBe('lower');
    expect(scale).toBe(1);
  });

  it('puts up with an uneven pace that can still be watched', () => {
    let frame = 0;
    expect(run(() => (frame++ % 2 === 0 ? 0.06 : 1 / 60), 120).advice).not.toContain('stop');
  });

  it('forgives a very long frame now and then', () => {
    let frame = 0;
    expect(run(() => (frame++ % 120 === 60 ? 0.6 : 1 / 60), 120).advice).toEqual([]);
  });

  it('goes on with fewer pixels where the visitor wants motion all the same', () => {
    expect(run((pixels) => 0.05 + 0.45 * pixels, 60, new FrameWatch(), LEAST, true).advice[0]).toBe('lower');
  });

  it('stops where fewer pixels help but not enough', () => {
    expect(run((pixels) => 0.06 + 0.2 * pixels, 60).advice.at(-1)).toBe('stop');
  });

  it('does not try again and again what did not help', () => {
    const watch = new FrameWatch();
    run(() => 1 / 30, 60, watch);
    expect(run(() => 1 / 30, 60, watch).advice).toEqual([]);
  });

  it('keeps watching after that: a scene that is hopeless still stops the page', () => {
    const watch = new FrameWatch();
    run(() => 1 / 30, 60, watch);
    const { advice, after } = run(() => 1 / 8, 60, watch);
    expect(advice.at(-1)).toBe('stop');
    expect(after).toBeLessThan(5);
  });

  it('has nothing to give back where there were no pixels to spare', () => {
    expect(run(() => 1 / 30, 60, new FrameWatch(), 1).advice).toEqual([]);
    expect(run(() => 1 / 8, 60, new FrameWatch(), 1).advice).toEqual(['stop']);
  });

  it('does not stop for one hold-up, even where there were no pixels to spare', () => {
    let frame = 0;
    expect(run(() => (frame++ % 400 < 3 ? 0.3 : 1 / 60), 60, new FrameWatch(), 1).advice).toEqual([]);
  });
});
