import { clamp, damp } from '../gl/math';

const TURN_SECONDS = 0.95;

/** Settles with a small overshoot, like a card put down on a table. */
const settle = (t: number): number => 1 - Math.exp(-6.2 * t) * Math.cos(7.4 * t);

/** Register cards that turn over. The face you cannot see is also out of reach for keyboard and screen readers. */
export function setupRecords(moving: () => boolean): void {
  for (const card of document.querySelectorAll<HTMLElement>('[data-flip]')) {
    const front = card.querySelector<HTMLElement>('.record-front');
    const back = card.querySelector<HTMLElement>('.record-back');
    const slot = card.parentElement;
    if (!front || !back || !slot) continue;
    let turned = false;
    let from = 0;
    let to = 0;
    let started = -Infinity;
    let aim: readonly [number, number] = [0, 0];
    let lean: readonly [number, number] = [0, 0];
    let last = 0;
    let request = 0;

    const reach = (): void => {
      front.inert = moving() && turned;
      back.inert = moving() && !turned;
    };
    const draw = (now: number): void => {
      const dt = clamp((now - last) / 1000, 0.001, 0.05);
      last = now;
      const t = clamp((now - started) / 1000 / TURN_SECONDS);
      const angle = t < 1 ? from + (to - from) * settle(t) : to;
      lean = [damp(lean[0], aim[0], 8, dt), damp(lean[1], aim[1], 8, dt)];
      const lift = Math.sin(Math.PI * clamp(t)) * 90;
      card.style.transform = `translateZ(${lift.toFixed(1)}px) rotateX(${lean[1].toFixed(2)}deg) rotateY(${(angle + lean[0]).toFixed(2)}deg)`;
      const still = t >= 1 && Math.abs(lean[0] - aim[0]) + Math.abs(lean[1] - aim[1]) < 0.02;
      request = still ? 0 : requestAnimationFrame(draw);
    };
    const wake = (): void => {
      if (request) return;
      last = performance.now();
      request = requestAnimationFrame(draw);
    };
    card.addEventListener('click', (event) => {
      if (!(event.target as Element).closest('[data-turn]')) return;
      turned = !turned;
      from = to;
      to += 180;
      started = performance.now();
      reach();
      wake();
      (turned ? back : front).querySelector<HTMLElement>('[data-turn]')?.focus({ preventScroll: true });
    });
    slot.addEventListener('pointermove', (event) => {
      if (event.pointerType !== 'mouse' || !moving()) return;
      const box = slot.getBoundingClientRect();
      aim = [((event.clientX - box.left) / box.width - 0.5) * 11, -((event.clientY - box.top) / box.height - 0.5) * 9];
      wake();
    });
    slot.addEventListener('pointerleave', () => {
      aim = [0, 0];
      wake();
    });
    document.addEventListener('motionchange', () => {
      // Either way the card starts again with its front up.
      cancelAnimationFrame(request);
      [turned, from, to, started, request] = [false, 0, 0, -Infinity, 0];
      card.style.transform = '';
      reach();
    });
    reach();
  }
}
