import { archPoints } from './arch';
import { drawForm, randomFrom, range, type FormData, type Stroke } from './strokes';
import { HALF_BEAM } from './vessel';

/** Length of one loop of the vault. The shader wraps lines past the camera, so the passage never ends. */
export const PASSAGE_LENGTH = 44;

/** The vault repeated: ribs, planks and a boarded floor, seen from inside looking along +x. */
export function drawPassage(): FormData {
  const random = randomFrom(29);
  const strokes: Stroke[] = [];
  const ring = archPoints(15);
  const ribs = 80;
  for (const i of range(ribs)) {
    const x = (i / ribs) * PASSAGE_LENGTH;
    const major = i % 4 === 0;
    for (const [grow, shift] of major ? [[1, 0], [1.035, 0.07], [1, 0.14]] as const : [[1, 0]] as const) {
      strokes.push({ points: ring.map(([z, y]) => [x + shift, y * HALF_BEAM * grow, z * HALF_BEAM * grow] as const), weight: major ? 1.7 : 0.9, shade: major ? 1 : 0.6 });
    }
  }
  const board = 1.1;
  const boards = PASSAGE_LENGTH / board;
  ring.forEach(([z, y], r) => {
    if (r % 2) return;
    for (const i of range(boards)) {
      if (random() < 0.12) continue;
      const x = i * board;
      strokes.push({ points: [[x, y * HALF_BEAM, z * HALF_BEAM], [x + board * 0.92, y * HALF_BEAM, z * HALF_BEAM]], weight: 0.8, shade: 0.5 });
    }
  });
  for (const r of range(17)) {
    const z = -HALF_BEAM + (r / 16) * HALF_BEAM * 2;
    for (const i of range(boards)) {
      const x = i * board + (r % 2) * 0.55;
      strokes.push({ points: [[x, 0, z], [x + board * 0.96, 0, z]], weight: 0.8, shade: 0.55 });
      if (r < 16) strokes.push({ points: [[x, 0, z], [x, 0, z + (HALF_BEAM * 2) / 16]], weight: 0.7, shade: 0.4 });
    }
  }
  for (const i of range(900)) {
    const angle = random() * Math.PI;
    const reach = HALF_BEAM * (0.35 + 0.6 * Math.sqrt(random()));
    const x = random() * PASSAGE_LENGTH;
    strokes.push({ points: [[x, 0.1 + Math.sin(angle) * reach, Math.cos(angle) * reach], [x + 0.25 + random() * 0.5, 0.1 + Math.sin(angle) * reach, Math.cos(angle) * reach]], weight: 1.1, shade: 0.75, accent: i % 9 === 0 });
  }
  return drawForm(strokes, (x, y, z) => [x, Math.atan2(y - 0.5, z)]);
}
