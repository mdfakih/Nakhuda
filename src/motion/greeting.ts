import { smoothstep } from '../gl/math';

/** One showing: a stroke across the name that uncovers the Urdu, as a visitor's own swipe would. */
const SECONDS = 1.5;
/** Seconds after the first drawing. With a mouse the map has grown by then. A phone cannot wait: people scroll on. */
const FIRST = { touch: 1.2, mouse: 3.7 } as const;
const TIMES = { touch: 3, mouse: 1 } as const;
const PAUSE = 6.5;
/** Seconds that the name has to stand free again, after a finger or a scroll. */
const REST = 1.2;

/** How strongly the ring that stands for a finger shows. */
export const FADE = 0.85;

/**
 * Decides when the page shows by itself what a swipe does. With a mouse that happens once, because a pointer finds out
 * on its own way across. A finger only touches the name on purpose, so there it comes back until it has been tried.
 */
export class Greeting {
  readonly #touch: boolean;
  #left: number;
  #due: number;
  #began: number | null = null;
  #at = 0;

  /** `tried`: the visitor has swiped before, on this page. */
  constructor(touch: boolean, tried = false) {
    this.#touch = touch;
    this.#left = tried ? 0 : TIMES[touch ? 'touch' : 'mouse'];
    this.#due = FIRST[touch ? 'touch' : 'mouse'];
  }

  /** The visitor knows. */
  stop(): void {
    this.#left = 0;
  }

  /** `free`: nobody is touching or scrolling. Returns the part of the stroke since the last frame, from 0 to 1, or null. */
  next(age: number, free: boolean): readonly [number, number] | null {
    if (this.#left === 0) return null;
    if (!free) {
      this.#giveWay(age);
      return null;
    }
    if (age < this.#due) return null;
    // The page was in the background, or stuck. A mouse has long moved on.
    if (!this.#touch && this.#began === null && age > this.#due + SECONDS) this.stop();
    if (this.#left === 0) return null;
    if (this.#began === null) [this.#began, this.#at] = [age, 0];
    const step = [this.#at, Math.min(1, (age - this.#began) / SECONDS)] as const;
    this.#at = step[1];
    if (step[1] === 1) this.#end(age + PAUSE);
    return step;
  }

  #giveWay(age: number): void {
    if (!this.#touch) {
      if (age >= this.#due) this.stop();
      return;
    }
    if (this.#began !== null) this.#end(age);
    this.#due = Math.max(this.#due, age + REST);
  }

  #end(due: number): void {
    this.#began = null;
    this.#left--;
    this.#due = due;
  }
}

/** Opacity of the ring at a moment of the stroke. */
export const fingerShows = (s: number): number => FADE * smoothstep(0, 0.15, s) * (1 - smoothstep(0.82, 1, s));
