import { PackedReader } from './packed';
import { drawForm, type FormData } from './strokes';

/** The engraved word is 1500 cells wide in the file. Drawn 7 units wide, standing on y = 0. */
const CELLS_WIDE = 1500;
export const WORD_WIDTH = 7;
export const WORD_HEIGHT = 4.28;

/** Reads word.bin, once unpacked: steps per cell, how many points each line has, then the points around the middle. */
export function drawWord(buffer: ArrayBuffer): FormData {
  const reader = new PackedReader(buffer);
  const [stepsPerCell = 0] = reader.list();
  const counts = reader.list();
  const [x, y] = [reader.track(), reader.track()];
  if (stepsPerCell <= 0 || counts.reduce((sum, n) => sum + n, 0) !== x.length || x.length !== y.length) throw new RangeError('The word has a broken line');
  const scale = WORD_WIDTH / (CELLS_WIDE * stepsPerCell);
  let at = 0;
  return drawForm(
    Array.from(counts, (count) => {
      const from = at;
      at += count;
      return { points: Array.from({ length: count }, (_, k) => [x[from + k]! * scale, y[from + k]! * scale + WORD_HEIGHT / 2, 0] as const), weight: 1.15, shade: 0.92 };
    }),
  );
}
