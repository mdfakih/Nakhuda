/**
 * A hanging line with a weight, solved with position-based Verlet steps.
 * Fixed time step: the swing is the same on a 60 Hz laptop and a 120 Hz phone.
 */
const STEP = 1 / 120;
const GRAVITY = 2600;
const ROUNDS = 14;
const MAX_CATCH_UP = 0.05;

export class Rope {
  readonly nodes: Float32Array;
  readonly #before: Float32Array;
  readonly #count: number;
  #debt = 0;
  #held: readonly [number, number] | null = null;

  constructor(private anchorX: number, private anchorY: number, private length: number, count = 14) {
    this.#count = count;
    this.nodes = new Float32Array(count * 2);
    this.#before = new Float32Array(count * 2);
    this.settle();
  }

  /** Straight down and still. */
  settle(): void {
    const link = this.length / (this.#count - 1);
    for (let i = 0; i < this.#count; i++) this.nodes.set([this.anchorX, this.anchorY + link * i], i * 2);
    this.#before.set(this.nodes);
  }

  moveTo(anchorX: number, anchorY: number, length: number): void {
    // A jump (page resize, link to another section) should not crack the line like a whip.
    const jump = Math.abs(length - this.length) > 240 || Math.abs(anchorX - this.anchorX) > 160;
    // The line travels with its hook and only lags a little, or a long move would fling the weight.
    const carried = (anchorX - this.anchorX) * 0.92;
    this.anchorX = anchorX;
    this.anchorY = anchorY;
    this.length = Math.max(20, length);
    if (jump) {
      this.settle();
      return;
    }
    for (let i = 0; i < this.nodes.length; i += 2) {
      this.nodes[i]! += carried;
      this.#before[i]! += carried;
    }
  }

  /** Adds speed to the weight, in px per second. */
  kick(speedX: number, speedY = 0): void {
    const last = (this.#count - 1) * 2;
    this.#before[last]! -= speedX * STEP;
    this.#before[last + 1]! -= speedY * STEP;
  }

  /** Holds the weight at a point until it is let go. */
  hold(x: number, y: number): void {
    this.#held = [x, y];
    this.nodes.set(this.#held, (this.#count - 1) * 2);
  }

  letGo(): void {
    this.#held = null;
  }

  get weight(): readonly [number, number] {
    return [this.nodes[(this.#count - 1) * 2]!, this.nodes[(this.#count - 1) * 2 + 1]!];
  }

  /** Angle of the last stretch of line: 0 hangs straight, positive leans right. */
  get lean(): number {
    const from = (this.#count - 4) * 2;
    const [x, y] = this.weight;
    return Math.atan2(x - this.nodes[from]!, Math.max(1, y - this.nodes[from + 1]!));
  }

  advance(seconds: number): void {
    this.#debt = Math.min(MAX_CATCH_UP, this.#debt + seconds);
    while (this.#debt >= STEP) {
      this.#debt -= STEP;
      this.#step();
    }
  }

  #step(): void {
    const { nodes } = this;
    const before = this.#before;
    const last = this.#count - 1;
    for (let i = 1; i <= last; i++) {
      const drag = i === last ? 0.9965 : 0.985;
      for (const axis of [0, 1]) {
        const at = i * 2 + axis;
        const now = nodes[at]!;
        nodes[at] = now + (now - before[at]!) * drag + (axis ? GRAVITY * STEP * STEP : 0);
        before[at] = now;
      }
    }
    const link = this.length / last;
    for (let round = 0; round < ROUNDS; round++) {
      nodes[0] = this.anchorX;
      nodes[1] = this.anchorY;
      for (let i = 1; i <= last; i++) {
        const [a, b] = [(i - 1) * 2, i * 2];
        const dx = nodes[b]! - nodes[a]!;
        const dy = nodes[b + 1]! - nodes[a + 1]!;
        const d = Math.hypot(dx, dy) || 1e-6;
        const pull = (d - link) / d;
        // The weight is heavy: it barely gives way to the line above it.
        const upper = i === 1 ? 0 : i === last ? 0.92 : 0.5;
        const lower = 1 - upper;
        nodes[a] = nodes[a]! + dx * pull * upper;
        nodes[a + 1] = nodes[a + 1]! + dy * pull * upper;
        nodes[b] = nodes[b]! - dx * pull * lower;
        nodes[b + 1] = nodes[b + 1]! - dy * pull * lower;
      }
    }
    if (!this.#held) return;
    nodes.set(this.#held, last * 2);
    before.set(this.#held, last * 2);
  }
}
