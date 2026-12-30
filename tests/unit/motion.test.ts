import { describe, expect, it } from 'vitest';
import { smoothstep } from '../../src/gl/math';
import { SHEET_RATIO, type SheetPose } from '../../src/gl/sheets';
import { nightAt, paperAt } from '../../src/motion/dusk';
import { isDark } from '../../src/motion/header';
import { PlumbLine, hangingPlace, sounding } from '../../src/motion/line';
import { introductionGone, poseSheets } from '../../src/motion/pages';
import { plainScreen } from '../../src/motion/room';
import { Rope } from '../../src/motion/rope';
import { presence } from '../../src/motion/scenes';
import { STAGE_COUNT, createScore, type Anchor, type Frame, type SceneName } from '../../src/motion/score';
import { Spin } from '../../src/motion/spin';
import { cut, linear, track, trackVector } from '../../src/motion/track';
import { Turntable } from '../../src/motion/turntable';

describe('track', () => {
  const ramp = track([[0, 0], [100, 10, linear], [100, 20, cut], [200, 20]]);
  it('holds before the first key and after the last', () => {
    expect(ramp(-50)).toBe(0);
    expect(ramp(999)).toBe(20);
  });
  it('eases between keys and jumps at a cut', () => {
    expect(ramp(50)).toBeCloseTo(5);
    expect(ramp(99.99)).toBeCloseTo(10, 1);
    expect(ramp(100)).toBe(20);
  });
  it('moves vectors part by part', () => {
    expect(trackVector([[0, [0, 10]], [10, [10, 0], linear]])(5)).toEqual([5, 5]);
  });
  it('copes with keys that run backwards on an odd window size', () => {
    const odd = track([[0, 0], [100, 1, linear], [80, 2, linear], [200, 3, linear]]);
    expect(odd(100)).toBe(2);
    expect(odd(150)).toBeCloseTo(2.5);
  });
  it('refuses to be empty', () => {
    expect(() => track([])).toThrow(RangeError);
  });
});

/** Scene heights as the style sheet sets them, in screens. */
const HEIGHTS: readonly (readonly [SceneName, number, boolean])[] = [
  ['hero', 2, true], ['name', 2.2, true], ['hull', 3.4, true], ['passage', 2.9, true], ['orion', 3, true], ['enclave', 3, true],
  ['stages', 8, true], ['conditions', 2.4, true], ['practice', 1, false], ['contact', 1.6, false],
];
function layOut(height: number): { at: Anchor; end: number } {
  let top = 0;
  const places = new Map(HEIGHTS.map(([name, screens, pinned]) => {
    const scene = { top, height: screens * height, pinned };
    top += scene.height;
    return [name, scene] as const;
  }));
  return {
    end: top,
    at: (name, p) => {
      const scene = places.get(name)!;
      return scene.pinned ? scene.top + p * (scene.height - height) : scene.top - height * (1 - p);
    },
  };
}
const numbersIn = (value: unknown): number[] => (typeof value === 'number' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(numbersIn) : []);

describe('score', () => {
  const screens = [[1440, 810], [1920, 1080], [3440, 1440], [1024, 768], [768, 1024], [390, 844], [320, 568], [844, 390], [360, 512], [280, 620], [3840, 1900]] as const;
  it.each(screens)('gives sane numbers everywhere on %i by %i', (width, height) => {
    const { at, end } = layOut(height);
    const score = createScore(at, plainScreen(width, height));
    for (let y = -height; y < end + height; y += height / 40) {
      const frame = score(y);
      expect(numbersIn(frame).every(Number.isFinite)).toBe(true);
      for (const share of [frame.morph, frame.night, frame.sea, frame.lines, frame.pages, frame.pour, frame.landfall, frame.riseOrion, frame.riseEnclave]) {
        expect(share).toBeGreaterThanOrEqual(-1e-9);
        expect(share).toBeLessThanOrEqual(1 + 1e-9);
      }
    }
  });

  const { at, end } = layOut(810);
  const score = createScore(at, plainScreen(1440, 810));
  it('turns each drawing into the next without a gap', () => {
    let before = score(0);
    for (let y = 0; y < end; y += 4) {
      const frame = score(y);
      if (frame.from !== before.from) expect(frame.from).toBe(before.to);
      before = frame;
    }
    expect(before.to).toBe('city');
  });
  it('moves the camera smoothly except behind the gate', () => {
    const [gateFrom, gateTo] = [at('passage', 0.98), at('passage', 1)];
    for (let y = 0; y < end; y += 4) {
      if (y > gateFrom - 4 && y < gateTo) continue;
      const [a, b] = [score(y).eye, score(y + 4).eye];
      expect(Math.hypot(...a.map((v, i) => v - b[i]!))).toBeLessThan(0.6);
    }
  });
  it('lights every home before the scene ends, and none before it starts', () => {
    expect(score(at('orion', 0.4)).litOrion).toBe(0);
    expect(score(at('orion', 0.8)).litOrion).toBeGreaterThanOrEqual(64);
    expect(score(at('enclave', 0.75)).litEnclave).toBeGreaterThanOrEqual(197);
  });
  it('rests on every sheet in turn', () => {
    const seen = new Set<number>();
    for (let p = 0; p < 0.9; p += 0.002) {
      const { page } = score(at('stages', p));
      if (Math.abs(page - Math.round(page)) < 0.01) seen.add(Math.round(page));
    }
    expect([...seen].sort()).toEqual(Array.from({ length: STAGE_COUNT }, (_, i) => i));
  });
  it('opens the gate until it covers the screen', () => {
    const { gate } = score(at('passage', 0.96));
    expect(gate.half).toBeGreaterThan(1440);
    expect(score(at('passage', 0.4)).gate.half).toBe(0);
  });
});

describe('dusk', () => {
  it('is all day at 0 and all night at 1', () => {
    for (const up of [0, 0.5, 1]) {
      expect(nightAt(0, up)).toBe(0);
      expect(nightAt(1, up)).toBe(1);
    }
  });
  it('reaches the ground before the sky', () => {
    expect(nightAt(0.4, 0)).toBeGreaterThan(nightAt(0.4, 1));
    expect(isDark(0.5, 0.1)).toBe(true);
    expect(isDark(0.5, 0.95)).toBe(false);
  });
  it('names the same papers as the style sheet', () => {
    expect(paperAt(0, 0, 0.5)).toBe('rgb(240 215 136)');
    expect(paperAt(0, 1, 0.5)).toBe('rgb(140 198 214)');
    expect(paperAt(1, 0, 0.5)).toBe('rgb(9 36 45)');
  });
});

describe('sheets', () => {
  const still = { pages: 1, pour: 0 };
  const desktop = plainScreen(1440, 810);
  it('hangs them far to near', () => {
    const poses = poseSheets({ ...still, page: 2 }, desktop);
    expect(poses.map((p) => p.index)).toEqual([5, 4, 3, 2]);
    expect(poses.every((p, i) => i === 0 || p.z >= poses[i - 1]!.z)).toBe(true);
  });
  it('keeps the one being read flat and facing the reader', () => {
    const pose = poseSheets({ ...still, page: 3 }, desktop).at(-1)!;
    expect(pose).toMatchObject({ index: 3, z: -0, curl: 0, alpha: 1, turn: [0, -0, 0] });
  });
  it('never brings a sheet through the lens while it can be seen', () => {
    for (let page = -0.5; page < 6; page += 0.01) {
      for (const pose of poseSheets({ ...still, page }, plainScreen(390, 844))) if (pose.alpha > 0.01) expect(pose.z).toBeLessThan(844 * 1.25);
    }
  });
  it('gives the drawings the room of the introduction once that has gone', () => {
    const phone = plainScreen(390, 664);
    const { sheets } = phone.rooms;
    const screen = { ...phone, rooms: { ...phone.rooms, sheets: { ...sheets, top: 240 }, sheetsAlone: { ...sheets, top: 130 } } };
    const [first, later] = [0, 3].map((page) => poseSheets({ ...still, page }, screen).at(-1)!) as [SheetPose, SheetPose];
    expect([introductionGone(0), introductionGone(3)]).toEqual([0, 1]);
    expect(first.y - first.width / SHEET_RATIO / 2).toBeGreaterThan(240);
    expect(later.y - later.width / SHEET_RATIO / 2).toBeGreaterThan(130);
    expect(later.width).toBeGreaterThan(first.width);
  });
  it('pours only the last one, then nothing is left', () => {
    expect(poseSheets({ pages: 1, pour: 0.5, page: 6 }, desktop).map((p) => p.pour)).toEqual([0.5]);
    expect(poseSheets({ pages: 1, pour: 1, page: 6 }, desktop)).toEqual([]);
    expect(poseSheets({ pages: 0, pour: 0, page: 6 }, desktop)).toEqual([]);
  });
});

describe('panels', () => {
  it('arrive, stay and leave', () => {
    const times = [0.2, 0.4, 0.6, 0.8] as const;
    expect([0.1, 0.3, 0.5, 0.7, 0.9].map((p) => presence(p, times))).toEqual([0, smoothstep(0.2, 0.4, 0.3), 1, 1 - smoothstep(0.6, 0.8, 0.7), 0]);
  });
});

const run = (rope: Rope, seconds: number, step = 1 / 60): void => {
  for (let t = 0; t < seconds; t += step) rope.advance(step);
};

describe('rope', () => {
  it('hangs straight and comes back to rest after a kick', () => {
    const rope = new Rope(100, 0, 300);
    rope.kick(700);
    run(rope, 0.3);
    expect(Math.abs(rope.weight[0] - 100)).toBeGreaterThan(20);
    run(rope, 25);
    expect(rope.weight[0]).toBeCloseTo(100, 0);
    expect(rope.weight[1]).toBeGreaterThan(296);
    expect(rope.weight[1]).toBeLessThan(306);
  });
  it('swings alike at 60 and 144 frames a second', () => {
    const [slow, fast] = [new Rope(0, 0, 200), new Rope(0, 0, 200)];
    slow.kick(500);
    fast.kick(500);
    run(slow, 0.5, 1 / 60);
    run(fast, 0.5, 1 / 144);
    expect(Math.abs(slow.weight[0] - fast.weight[0])).toBeLessThan(12);
  });
  it('is not flung about when its hook travels', () => {
    const rope = new Rope(1400, 0, 200);
    let widest = 0;
    for (let i = 0; i <= 30; i++) {
      const x = 1400 - (i / 30) * 400;
      rope.moveTo(x, 0, 200);
      rope.advance(1 / 60);
      widest = Math.max(widest, Math.abs(rope.weight[0] - x));
    }
    expect(widest).toBeLessThan(80);
  });
  it('stays in the hand that holds it, and falls when it is let go', () => {
    const rope = new Rope(0, 0, 200);
    rope.hold(60, 180);
    expect(rope.weight).toEqual([60, 180]);
    run(rope, 1);
    expect(rope.weight).toEqual([60, 180]);
    rope.letGo();
    run(rope, 0.2);
    expect(rope.weight[0]).toBeLessThan(50);
  });
  it('starts afresh after a long jump', () => {
    const rope = new Rope(0, 0, 100);
    rope.moveTo(900, 0, 600);
    expect(rope.weight).toEqual([900, 600]);
    expect(rope.lean).toBeCloseTo(0);
  });
});

describe('spin', () => {
  it('runs on after the hand lets go, and slows down', () => {
    const spin = new Spin({ keep: 0.3, limit: 9 });
    spin.grab();
    for (let i = 0; i < 6; i++) spin.drag(0.05, 1 / 60);
    spin.release();
    const speed = spin.speed;
    expect(speed).toBeGreaterThan(1);
    const angle = spin.angle;
    spin.advance(0.5);
    expect(spin.angle).toBeGreaterThan(angle);
    expect(spin.speed).toBeLessThan(speed);
  });
  it('forgets its speed when the hand stops first', () => {
    const spin = new Spin({ keep: 0.3 });
    spin.grab();
    spin.drag(0.2, 1 / 60);
    for (let i = 0; i < 60; i++) spin.advance(1 / 60);
    spin.release();
    expect(Math.abs(spin.speed)).toBeLessThan(0.2);
  });
  it('caps a knock', () => {
    const spin = new Spin({ keep: 0.3, limit: 5 });
    spin.knock(-40);
    expect(spin.speed).toBe(-5);
  });
});

/** A stand-in for the few parts of an element these classes touch. */
function fakeHandle(): HTMLElement & { send: (type: string, x: number, at: number) => void } {
  const target = new EventTarget();
  return Object.assign(target, {
    style: {} as CSSStyleDeclaration,
    setPointerCapture: () => undefined,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 200, height: 200 }) as DOMRect,
    send(type: string, x: number, at: number): void {
      const event = Object.assign(new Event(type), { clientX: x, clientY: 100, pointerId: 1 });
      Object.defineProperty(event, 'timeStamp', { value: at });
      target.dispatchEvent(event);
    },
  }) as unknown as HTMLElement & { send: (type: string, x: number, at: number) => void };
}

describe('turntable', () => {
  it('turns with a drag and keeps turning', () => {
    const handle = fakeHandle();
    const table = new Turntable(handle, new AbortController().signal);
    handle.send('pointerdown', 0, 0);
    [10, 22, 36, 52].forEach((x, i) => handle.send('pointermove', x, (i + 1) * 16));
    const held = table.angle;
    expect(held).toBeCloseTo(52 * 0.0085);
    handle.send('pointerup', 52, 80);
    table.advance(0.3);
    expect(table.angle).toBeGreaterThan(held);
    expect(table.kick).toBe(0);
  });
  it('answers a knock by the side it lands on', () => {
    const [left, right] = [fakeHandle(), fakeHandle()];
    const tables = [left, right].map((h) => new Turntable(h, new AbortController().signal));
    for (const [handle, x] of [[left, 10], [right, 190]] as const) {
      handle.send('pointerdown', x, 0);
      handle.send('pointerup', x, 40);
    }
    expect(tables[0]!.kick).toBe(1);
    tables.forEach((t) => t.advance(0.2));
    expect(tables[0]!.angle).toBeLessThan(0);
    expect(tables[1]!.angle).toBeGreaterThan(0);
    expect(tables[0]!.kick).toBeLessThan(1);
  });
  it('lets go when the browser takes the pointer away, without counting it as a knock', () => {
    const handle = fakeHandle();
    const table = new Turntable(handle, new AbortController().signal);
    handle.send('pointerdown', 10, 0);
    handle.send('pointercancel', 10, 20);
    handle.send('pointermove', 90, 40);
    expect([table.angle, table.kick]).toEqual([0, 0]);
  });
  it('stops listening when the page goes still', () => {
    const handle = fakeHandle();
    const abort = new AbortController();
    const table = new Turntable(handle, abort.signal);
    abort.abort();
    handle.send('pointerdown', 10, 0);
    handle.send('pointerup', 10, 20);
    expect(table.kick).toBe(0);
  });
});

describe('plumb line', () => {
  const form = { top: 20_100, right: 736 };
  const around = { width: 1440, height: 810, wide: true, unit: 1, scroll: 0, landing: 20_000, form };
  it('reads real metres, the way a chart prints a sounding', () => {
    expect(sounding(0)).toEqual(['0', '0']);
    expect(sounding((96 / 0.0254) * 5.4)).toEqual(['5', '4']);
    expect(sounding(-80)).toEqual(['0', '0']);
  });
  it('keeps to the margin on the way down and hangs over the town at the end', () => {
    const [x0, y0] = hangingPlace(around, 0);
    const [, y1] = hangingPlace({ ...around, scroll: 10_000 }, 0);
    const [x2, , size] = hangingPlace({ ...around, scroll: 20_000 }, 1);
    expect(x0).toBeGreaterThan(1380);
    expect(y1).toBeGreaterThan(y0);
    expect(x2).toBeLessThan(1100);
    expect(size).toBeGreaterThan(300);
  });
  it('is hauled out of the way of the form on a phone', () => {
    const phone = { width: 390, height: 844, wide: false, unit: 1, scroll: 20_900, landing: 20_000, form };
    const [, y, size] = hangingPlace(phone, 1);
    expect(y + size).toBeLessThan(0);
  });

  const makeLine = (): { line: PlumbLine; handle: ReturnType<typeof fakeHandle>; written: () => string } => {
    const handle = fakeHandle();
    let text = '';
    const depth = { style: {}, replaceChildren: (...parts: (string | { textContent: string })[]) => { text = parts.map((p) => (typeof p === 'string' ? p : `_${p.textContent}`)).join(''); } };
    const line = new PlumbLine(handle, depth as unknown as HTMLElement, new AbortController().signal);
    line.settle(hangingPlace(around, 0));
    return { line, handle, written: () => text };
  };
  it('writes the depth and carries its handle along', () => {
    const page = globalThis as { document?: unknown };
    page.document = { createElement: () => ({ textContent: '' }) };
    const { line, handle, written } = makeLine();
    const pose = line.advance({ ...around, scroll: 7559 }, { landfall: 0, pour: 0 }, 0, 1 / 60);
    expect(written()).toBe('2_0 m');
    expect(handle.style.transform).toContain('translate3d(13');
    expect(pose.line.length).toBe(28);
    delete page.document;
  });
  it('swings when tapped, and follows a drag', () => {
    const page = globalThis as { document?: unknown };
    page.document = { createElement: () => ({ textContent: '' }) };
    const { line, handle } = makeLine();
    const rest = line.weight[0];
    handle.send('pointerdown', rest, 0);
    handle.send('pointerup', rest, 30);
    let widest = 0;
    for (let i = 0; i < 40; i++) {
      line.advance(around, { landfall: 0, pour: 0 }, 0, 1 / 60);
      widest = Math.max(widest, Math.abs(line.weight[0] - rest));
    }
    expect(widest).toBeGreaterThan(15);
    handle.send('pointerdown', 100, 1000);
    const from = line.weight[0];
    handle.send('pointermove', 60, 1016);
    expect(line.weight[0]).toBeCloseTo(from - 40);
    handle.send('pointercancel', 60, 1032);
    delete page.document;
  });
  it('gives way to the form where the two overlap', () => {
    const page = globalThis as { document?: unknown };
    page.document = { createElement: () => ({ textContent: '' }) };
    const { line, handle } = makeLine();
    const narrow = { ...around, width: 1024, height: 768, scroll: 20_000 };
    const settled = (place: typeof around): string => {
      line.settle(hangingPlace(place, 1));
      line.advance(place, { landfall: 1, pour: 1 }, 0, 1 / 60);
      return handle.style.pointerEvents;
    };
    expect(settled(narrow)).toBe('none');
    expect(settled({ ...narrow, width: 1600 })).toBe('');
    expect(settled({ ...narrow, form: { top: 21_000, right: 736 } })).toBe('');
    delete page.document;
  });
  it('shakes while the last sheet pours in', () => {
    const page = globalThis as { document?: unknown };
    page.document = { createElement: () => ({ textContent: '' }) };
    const { line } = makeLine();
    const poses = Array.from({ length: 30 }, (_, i) => line.advance(around, { landfall: 0, pour: 0.4 + i * 0.01 } satisfies Pick<Frame, 'landfall' | 'pour'>, 0, 1 / 60).lean);
    expect(Math.max(...poses.map(Math.abs))).toBeGreaterThan(0.001);
    delete page.document;
  });
});
