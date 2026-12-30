import { PackedReader } from './packed';
import { SEGMENTS, drawForm, type FormData, type Stroke } from './strokes';

/** "NK2". Written by scripts/build-city.mjs. */
const MAGIC = 0x324b4e;
const METRES_PER_KM = 1000;

export interface CityData {
  readonly form: FormData;
  /** Travel distance from the middle of town along the streets, 0 to 1. */
  readonly reach: Float32Array;
  /** Water surface, x and z pairs in km, with triangle indices. */
  readonly water: Float32Array;
  readonly waterIndex: Uint16Array;
  /** Shore-parallel lines: start x z, end x z. */
  readonly shore: Float32Array;
  readonly shoreDepth: Float32Array;
}

/** Street classes as the map prints them: lanes, collectors, main roads, highways. */
const WEIGHTS = [0.72, 1.05, 1.7, 2.3] as const;
const SHADES = [0.62, 0.82, 0.96, 1] as const;

interface Lines {
  /** For each line, the number of its first point, and a small number that says what it is. */
  readonly lines: readonly { readonly from: number; readonly to: number; readonly note: number }[];
  readonly x: Int32Array;
  readonly y: Int32Array;
}

/** `room`: how many values a note can have. It shares a number with the count of points. */
function readLines(reader: PackedReader, room: number): Lines {
  let to = 0;
  const lines = Array.from(reader.list(), (packed) => {
    const from = to;
    to += Math.floor(packed / room);
    return { from, to, note: packed % room };
  });
  const [x, y] = [reader.track(), reader.track()];
  if (x.length !== to || y.length !== to) throw new RangeError('The map has lines without points');
  return { lines, x, y };
}

const range = (from: number, to: number): number[] => Array.from({ length: to - from }, (_, i) => from + i);

/** Cuts whole streets into the pieces that every drawing is made of. */
function drawStreets({ lines, x, y }: Lines, reach: Int32Array, km: number): Pick<CityData, 'form' | 'reach'> {
  const furthest = reach.reduce((most, r) => Math.max(most, r), 1);
  // While the streets are being cut, the height of a point carries its reach, so that every piece gets its share of it.
  const streets = lines.map(({ from, to, note }): Stroke => ({
    points: range(from, to).map((i) => [x[i]! * km, reach[i]! / furthest, -y[i]! * km] as const),
    weight: WEIGHTS[note]!,
    shade: SHADES[note]!,
  }));
  const { a, b } = drawForm(streets, (east, _, south) => [east, -south]);
  const middles = Float32Array.from({ length: SEGMENTS }, (_, i) => (a[i * 4 + 1]! + b[i * 4 + 1]!) / 2);
  const flat = (points: Float32Array): Float32Array => points.map((value, i) => (i % 4 === 1 ? 0 : value));
  return { form: { a: flat(a), b: flat(b) }, reach: middles };
}

/** Reads city.bin, once unpacked. North is up on paper, so north is -z here. One unit is one kilometre. */
export function readCity(buffer: ArrayBuffer, unitsPerMetre: number): CityData {
  const reader = new PackedReader(buffer);
  if (reader.list()[0] !== MAGIC) throw new TypeError('City data has an unknown layout');
  const km = 1 / (unitsPerMetre * METRES_PER_KM);
  const streets = drawStreets(readLines(reader, WEIGHTS.length), reader.track(), km);

  const [wx, wy] = [reader.track(), reader.track()];
  const water = Float32Array.from({ length: wx.length * 2 }, (_, i) => (i % 2 ? -wy[i >> 1]! : wx[i >> 1]!) * km);
  const waterIndex = Uint16Array.from(reader.track());

  const { lines, x, y } = readLines(reader, 8);
  const strokes = lines.flatMap(({ from, to, note }) => range(from, to - 1).map((i) => ({ ends: [x[i]! * km, -y[i]! * km, x[i + 1]! * km, -y[i + 1]! * km], depth: note })));
  return {
    ...streets,
    water,
    waterIndex,
    shore: Float32Array.from(strokes.flatMap((s) => s.ends)),
    shoreDepth: Float32Array.from(strokes, (s) => s.depth),
  };
}
