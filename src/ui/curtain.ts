import { APEX, doorwayPath } from '../forms/arch';

const HALF_SECONDS = 0.42;
let busy = false;

/** Closes an arch over the page, runs the change behind it, and opens the arch again. */
export async function throughTheArch(change: () => void): Promise<void> {
  const curtain = document.querySelector<HTMLElement>('#curtain');
  if (!curtain || busy) {
    change();
    return;
  }
  busy = true;
  const { style } = curtain;
  const [w, h] = [innerWidth, innerHeight];
  // Wide enough that the opening clears every corner of the screen.
  const widest = Math.max(w * 1.15, (h * 1.5) / APEX);
  const cut = (open: number): void => {
    const half = widest * open;
    style.clipPath = `path(evenodd, 'M0 0H${w}V${h}H0Z ${doorwayPath(w / 2, h * 0.62 + half * 0.9, half, 0.35)}')`;
  };
  const play = (ease: (t: number) => number): Promise<void> =>
    new Promise((resolve) => {
      const start = performance.now();
      const draw = (now: number): void => {
        const t = Math.min(1, (now - start) / 1000 / HALF_SECONDS);
        cut(ease(t));
        if (t < 1) requestAnimationFrame(draw);
        else resolve();
      };
      requestAnimationFrame(draw);
    });
  try {
    cut(1);
    style.visibility = 'visible';
    await play((t) => (1 - t) ** 2.4);
    change();
    // Two frames let the new position draw before it is shown.
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    await play((t) => t ** 2.2);
  } finally {
    style.visibility = 'hidden';
    busy = false;
  }
}
