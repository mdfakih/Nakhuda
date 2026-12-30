/**
 * The practice's arch: two arcs, each centred past the middle of the opening.
 * Upright it is a doorway and a vault. Turned over it is the section of a hull.
 * The brand mark, the hull, the vault and the page reveal all use these numbers.
 */
export const CENTRE_OFFSET = 0.6;
export const RADIUS = 1 + CENTRE_OFFSET;
export const APEX = Math.sqrt(RADIUS ** 2 - CENTRE_OFFSET ** 2);

/** Half width of a unit arch at height t, where t runs from 0 at the springing to 1 at the apex. */
export const halfWidthAt = (t: number): number => Math.max(0, Math.sqrt(Math.max(0, RADIUS ** 2 - (t * APEX) ** 2)) - CENTRE_OFFSET);

/** Points of an arch from left springing over the apex to right springing: [across, up] for half width 1. */
export function archPoints(steps: number): [number, number][] {
  const top = Math.acos(CENTRE_OFFSET / RADIUS);
  const right = Array.from({ length: steps + 1 }, (_, i): [number, number] => {
    const angle = (i / steps) * top;
    return [RADIUS * Math.cos(angle) - CENTRE_OFFSET, RADIUS * Math.sin(angle)];
  });
  const left = right.slice(0, -1).map(([x, y]): [number, number] => [-x, y]);
  return [...left, ...right.reverse()];
}

/** Whether a point lies inside an arch without jambs. Pixels, y down. */
export function archHolds(arch: { readonly x: number; readonly base: number; readonly half: number }, x: number, y: number): boolean {
  const up = arch.base - y;
  return up >= 0 && Math.hypot(Math.abs(x - arch.x) + CENTRE_OFFSET * arch.half, up) < RADIUS * arch.half;
}

/** SVG path for a doorway: straight jambs from `base` up to the springing, then the arch. Pixels, y down. */
export function doorwayPath(centreX: number, base: number, halfWidth: number, jamb: number): string {
  const w = Math.max(0, halfWidth);
  const spring = base - jamb * w;
  const r = (RADIUS * w).toFixed(2);
  const f = (n: number): string => n.toFixed(2);
  return (
    `M${f(centreX - w)} ${f(base)}V${f(spring)}` +
    `A${r} ${r} 0 0 1 ${f(centreX)} ${f(spring - APEX * w)}` +
    `A${r} ${r} 0 0 1 ${f(centreX + w)} ${f(spring)}V${f(base)}Z`
  );
}
