/** Something heavy on a pivot: drag it, flick it, or knock it with a click, and it runs on and slows down. */
export interface SpinOptions {
  /** Share of speed left after one second of free running. */
  readonly keep: number;
  readonly limit?: number;
}

export class Spin {
  angle = 0;
  speed = 0;
  #held = false;

  constructor(private readonly options: SpinOptions) {}

  grab(): void {
    this.#held = true;
    this.speed = 0;
  }

  /** Moves with the hand and remembers how fast it went. */
  drag(delta: number, seconds: number): void {
    this.angle += delta;
    const now = delta / Math.max(seconds, 1 / 240);
    this.speed += (this.#clamp(now) - this.speed) * 0.35;
  }

  release(): void {
    this.#held = false;
  }

  knock(impulse: number): void {
    this.speed = this.#clamp(this.speed + impulse);
  }

  advance(seconds: number): number {
    if (this.#held) {
      // A hand that has stopped moving should not leave speed behind.
      this.speed *= 0.02 ** seconds;
      return this.angle;
    }
    this.speed *= this.options.keep ** seconds;
    this.angle += this.speed * seconds;
    return this.angle;
  }

  #clamp(value: number): number {
    const limit = this.options.limit ?? Infinity;
    return Math.min(limit, Math.max(-limit, value));
  }
}
