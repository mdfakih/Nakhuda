/** Build-time helpers for street networks. Pure functions, no I/O. */

/** A binary heap of [distance, node], nearest first. */
class Nearest {
  #heap = [];

  get size() {
    return this.#heap.length;
  }

  push(item) {
    const heap = this.#heap;
    heap.push(item);
    for (let i = heap.length - 1; i > 0; ) {
      const parent = (i - 1) >> 1;
      if (heap[parent][0] <= heap[i][0]) break;
      [heap[parent], heap[i]] = [heap[i], heap[parent]];
      i = parent;
    }
  }

  pop() {
    const heap = this.#heap;
    const [top] = heap;
    const tail = heap.pop();
    if (!heap.length) return top;
    heap[0] = tail;
    for (let i = 0; ; ) {
      const [left, right] = [2 * i + 1, 2 * i + 2];
      let least = i;
      if (left < heap.length && heap[left][0] < heap[least][0]) least = left;
      if (right < heap.length && heap[right][0] < heap[least][0]) least = right;
      if (least === i) return top;
      [heap[least], heap[i]] = [heap[i], heap[least]];
      i = least;
    }
  }
}

/** Numbers the points of all lines. Lines that share a point share its number. */
function numberPoints(lines) {
  const ids = new Map();
  const nodes = [];
  const idOf = (point) => {
    const key = `${point[0].toFixed(1)},${point[1].toFixed(1)}`;
    if (!ids.has(key)) ids.set(key, nodes.push(point) - 1);
    return ids.get(key);
  };
  return { nodes, lineNodes: lines.map((line) => line.map(idOf)) };
}

/**
 * Travel distance along the streets from the middle of town (0, 0) to every point, so the map can grow the way a town does.
 * Places that no street reaches get their distance as the crow flies, and a third more.
 */
export function networkDistance(lines) {
  const { nodes, lineNodes } = numberPoints(lines);
  const links = nodes.map(() => []);
  for (const list of lineNodes) {
    list.slice(1).forEach((b, i) => {
      const a = list[i];
      const length = Math.hypot(nodes[a][0] - nodes[b][0], nodes[a][1] - nodes[b][1]);
      links[a].push([b, length]);
      links[b].push([a, length]);
    });
  }
  const fromMiddle = (node) => Math.hypot(...nodes[node]);
  const start = nodes.reduce((best, _, i) => (fromMiddle(i) < fromMiddle(best) ? i : best), 0);
  const distance = new Float64Array(nodes.length).fill(Infinity);
  distance[start] = 0;
  const queue = new Nearest();
  queue.push([0, start]);
  while (queue.size) {
    const [far, node] = queue.pop();
    if (far > distance[node]) continue;
    for (const [next, length] of links[node]) {
      if (far + length >= distance[next]) continue;
      distance[next] = far + length;
      queue.push([distance[next], next]);
    }
  }
  return lineNodes.map((list) => list.map((node) => (Number.isFinite(distance[node]) ? distance[node] : fromMiddle(node) * 1.35)));
}

/** Lines that meet end to end become one. Fewer lines mean fewer starting points to store. */
export function joinEnds(lines) {
  const keyOf = ([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`;
  const meeting = new Map();
  lines.forEach((line, i) => {
    for (const end of [line[0], line.at(-1)]) meeting.set(keyOf(end), [...(meeting.get(keyOf(end)) ?? []), i]);
  });
  const used = new Set();
  const extend = (line) => {
    const grown = [...line];
    for (;;) {
      const end = keyOf(grown.at(-1));
      const next = meeting.get(end)?.find((i) => !used.has(i));
      if (next === undefined) return grown;
      used.add(next);
      const more = keyOf(lines[next][0]) === end ? lines[next] : lines[next].toReversed();
      grown.push(...more.slice(1));
    }
  };
  return lines.flatMap((line, i) => {
    if (used.has(i)) return [];
    used.add(i);
    return [extend(extend(line).toReversed())];
  });
}
