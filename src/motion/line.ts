import { clamp, mix } from '../gl/math';
import type { PlumbPose } from '../gl/plumb';
import { Rope } from './rope';
import type { Frame } from './score';
import { Spin } from './spin';

/** CSS defines 96 px as one inch. */
const METRES_PER_PIXEL = 0.0254 / 96;
const TAP_SPEED = 60;
const HANDLE_SIZE = 62;
/** How far the handle in voyage.css reaches from the bob's top: to each side, and down. */
const HANDLE_REACH = [36, 92] as const;

export interface Surroundings {
  readonly width: number;
  readonly height: number;
  /** Text and drawing side by side, and how much larger than usual both are. */
  readonly wide: boolean;
  readonly unit: number;
  readonly scroll: number;
  /** Scroll position where the last section reaches the top. */
  readonly landing: number;
  /** The contact text and form: top in page pixels, right edge in screen pixels. */
  readonly form: { readonly top: number; readonly right: number };
}

/** Depth the way charts print a sounding: whole metres, with the tenth set small and low. */
export const sounding = (scroll: number): readonly [whole: string, tenth: string] => {
  const [whole = '0', tenth = '0'] = (Math.max(0, scroll) * METRES_PER_PIXEL).toFixed(1).split('.');
  return [whole, tenth];
};

/** Where the bob hangs: in the margin on the way down, large over the town at the end. Returns x, y and size. */
export function hangingPlace({ width: w, height: h, wide, unit, scroll, landing }: Surroundings, landfall: number): readonly [number, number, number] {
  const depth = clamp(scroll / Math.max(1, landing));
  const margin = wide ? w - Math.max(34, w * 0.028) : w - 15;
  const travel = mix(wide ? h * 0.13 : h * 0.12, h * 0.78, depth);
  // On a narrow screen the form comes up over the town, so the line is hauled in as it does.
  const hauled = wide ? 0 : Math.max(0, scroll - landing);
  const [townX, townY, townSize] = wide ? [w * 0.7, h * 0.24, Math.min(h * 0.4, 380 * unit)] : [w * 0.56, h * 0.17, Math.min(h * 0.26, w * 0.6)];
  return [mix(margin, townX, landfall), mix(travel, townY, landfall) - hauled, mix((wide ? HANDLE_SIZE : 38) * unit, townSize, landfall)];
}

/** The plumb line: sounding line on the way down the page, and a thing to swing. */
export class PlumbLine {
  readonly #rope = new Rope(0, 0, 100);
  readonly #spin = new Spin({ keep: 0.45, limit: 40 });
  #shown = '';

  constructor(private readonly handle: HTMLElement, private readonly depth: HTMLElement, signal: AbortSignal) {
    this.#listen(signal);
  }

  get weight(): readonly [number, number] {
    return this.#rope.weight;
  }

  settle(place: readonly [number, number, number]): void {
    this.#hang(place[0], place[1]);
    this.#rope.settle();
  }

  /** Lets out line until the bob hangs at y. The hook sits just above the screen, or higher once the bob is hauled out. */
  #hang(x: number, y: number): void {
    const hook = Math.min(-10, y - 24);
    this.#rope.moveTo(x, hook, y - hook);
  }

  advance(around: Surroundings, frame: Pick<Frame, 'landfall' | 'pour'>, pace: number, dt: number): PlumbPose {
    const [x, y, length] = hangingPlace(around, frame.landfall);
    this.#hang(x, y);
    // The last sheet pours in and shakes it.
    if (frame.pour > 0.35 && frame.pour < 0.98) this.#rope.kick(900 * Math.sin(frame.pour * 60) * dt);
    this.#rope.kick(clamp(pace * 0.12, -230, 230) * dt);
    this.#rope.advance(dt);
    this.#spin.advance(dt);
    const [bx, by] = this.#rope.weight;
    // Much larger than a finger, the handle need not grow as fast as the bob.
    const size = length / (HANDLE_SIZE * around.unit);
    const scale = size > 1 ? mix(1, size, 0.72) : size;
    this.handle.style.transform = `translate3d(${bx.toFixed(1)}px, ${by.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
    // The handle grows with the bob. Where it reaches over the form, the form wins.
    const [side, down] = HANDLE_REACH.map((reach) => reach * scale * around.unit) as [number, number];
    const overForm = by + down > around.form.top - around.scroll && bx - side < around.form.right;
    this.handle.style.pointerEvents = overForm ? 'none' : '';
    this.depth.style.opacity = frame.landfall > 0.05 ? '0' : '1';
    this.#read(around.scroll);
    return { line: this.#rope.nodes, length, lean: -this.#rope.lean, tilt: 0.06, spin: this.#spin.angle + around.scroll * 0.004 };
  }

  #read(scroll: number): void {
    const [whole, tenth] = sounding(scroll);
    if (this.#shown === whole + tenth) return;
    this.#shown = whole + tenth;
    const sub = document.createElement('sub');
    sub.textContent = tenth;
    this.depth.replaceChildren(whole, sub, ' m');
  }

  #listen(signal: AbortSignal): void {
    const { handle } = this;
    let grip: { readonly dx: number; readonly dy: number; readonly x: number; readonly at: number; readonly speed: number } | null = null;
    handle.addEventListener('pointerdown', (event) => {
      const [bx, by] = this.#rope.weight;
      handle.setPointerCapture(event.pointerId);
      grip = { dx: bx - event.clientX, dy: by - event.clientY, x: event.clientX, at: event.timeStamp, speed: 0 };
    }, { signal });
    handle.addEventListener('pointermove', (event) => {
      if (!grip) return;
      const dt = Math.max(0.004, (event.timeStamp - grip.at) / 1000);
      grip = { ...grip, speed: (event.clientX - grip.x) / dt, x: event.clientX, at: event.timeStamp };
      this.#rope.hold(event.clientX + grip.dx, event.clientY + grip.dy);
    }, { signal });
    handle.addEventListener('pointerup', () => {
      if (!grip) return;
      const flick = clamp(grip.speed, -1800, 1800);
      const tapped = Math.abs(flick) < TAP_SPEED;
      this.#rope.letGo();
      this.#rope.kick(tapped ? (Math.random() < 0.5 ? -700 : 700) : flick * 0.4);
      this.#spin.knock(tapped ? 14 : flick * 0.02);
      grip = null;
    }, { signal });
    handle.addEventListener('pointercancel', () => {
      this.#rope.letGo();
      grip = null;
    }, { signal });
  }
}
