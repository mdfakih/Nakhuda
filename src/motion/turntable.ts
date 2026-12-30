import { Spin } from './spin';

const RADIANS_PER_PIXEL = 0.0085;
const TAP_DISTANCE = 6;

/** A building that can be dragged round, thrown and knocked. Its windows answer a knock. */
export class Turntable {
  readonly #spin = new Spin({ keep: 0.34, limit: 9 });
  #kick = 0;

  constructor(handle: HTMLElement, signal: AbortSignal) {
    this.#listen(handle, signal);
  }

  get angle(): number {
    return this.#spin.angle;
  }

  /** 1 just after a knock, fading to 0. */
  get kick(): number {
    return this.#kick;
  }

  advance(dt: number): void {
    this.#spin.advance(dt);
    this.#kick = Math.max(0, this.#kick - dt * 0.7);
  }

  #listen(handle: HTMLElement, signal: AbortSignal): void {
    const spin = this.#spin;
    let grip: { readonly x: number; readonly at: number; readonly moved: number } | null = null;
    handle.addEventListener('pointerdown', (event) => {
      grip = { x: event.clientX, at: event.timeStamp, moved: 0 };
      handle.setPointerCapture(event.pointerId);
      spin.grab();
    }, { signal });
    handle.addEventListener('pointermove', (event) => {
      if (!grip) return;
      const delta = event.clientX - grip.x;
      spin.drag(delta * RADIANS_PER_PIXEL, (event.timeStamp - grip.at) / 1000);
      grip = { x: event.clientX, at: event.timeStamp, moved: grip.moved + Math.abs(delta) };
    }, { signal });
    const end = (event: PointerEvent): void => {
      if (!grip) return;
      spin.release();
      if (grip.moved < TAP_DISTANCE && event.type === 'pointerup') {
        // The further from the middle a knock lands, the harder it turns.
        const box = handle.getBoundingClientRect();
        const lever = (event.clientX - box.left) / box.width - 0.5;
        spin.knock((lever >= 0 ? 1 : -1) * (2.2 + Math.abs(lever) * 8));
        this.#kick = 1;
      }
      grip = null;
    };
    handle.addEventListener('pointerup', end, { signal });
    handle.addEventListener('pointercancel', end, { signal });
  }
}
