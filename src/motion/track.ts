/** Keyframes along the scroll: a value for every position, and nothing remembered between frames. */
export type Key<T extends number | readonly number[]> = readonly [position: number, value: T, ease?: Ease | undefined];
export type Ease = (t: number) => number;

export const linear: Ease = (t) => t;
export const smooth: Ease = (t) => t * t * (3 - 2 * t);
export const smoother: Ease = (t) => t * t * t * (t * (t * 6 - 15) + 10);
export const easeIn: Ease = (t) => t * t;
/** Holds the old value, then switches at the key. For changes hidden behind something. */
export const cut: Ease = (t) => (t < 1 ? 0 : 1);

function locate(keys: readonly Key<number | readonly number[]>[], at: number): readonly [index: number, t: number] {
  let i = 0;
  while (i < keys.length - 1 && keys[i + 1]![0] <= at) i++;
  const here = keys[i]!;
  const next = keys[i + 1];
  if (!next || at <= here[0]) return [i, 0];
  return [i, (next[2] ?? smooth)((at - here[0]) / Math.max(1e-6, next[0] - here[0]))];
}

/** Scene positions depend on the window. If an odd size puts two keys in the wrong order, the later one waits for the earlier. */
function inOrder<T extends number | readonly number[]>(keys: readonly Key<T>[]): readonly Key<T>[] {
  if (keys.length === 0) throw new RangeError('A track needs at least one key');
  let latest = -Infinity;
  return keys.map(([position, value, ease]) => {
    latest = Math.max(latest, position);
    return [latest, value, ease];
  });
}

export function track(given: readonly Key<number>[]): (at: number) => number {
  const keys = inOrder(given);
  return (at) => {
    const [i, t] = locate(keys, at);
    const here = keys[i]![1];
    return t === 0 ? here : here + (keys[i + 1]![1] - here) * t;
  };
}

export function trackVector(given: readonly Key<readonly number[]>[]): (at: number) => number[] {
  const keys = inOrder(given);
  return (at) => {
    const [i, t] = locate(keys, at);
    const here = keys[i]![1];
    const next = keys[i + 1]?.[1] ?? here;
    return here.map((v, k) => v + (next[k]! - v) * t);
  };
}
