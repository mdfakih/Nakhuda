import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { NumberWriter } from '../../scripts/lib/packing.mjs';
import { APEX, archPoints, doorwayPath, halfWidthAt } from '../../src/forms/arch';
import { ENCLAVE, ORION, panesOf } from '../../src/forms/blocks';
import { readCity } from '../../src/forms/city';
import { DRAWN } from '../../src/forms/index';
import { SEGMENTS, drawForm, gridOrder, randomFrom, shareSegments } from '../../src/forms/strokes';
import meta from '../../src/data/city-meta.json';
import { drawWord } from '../../src/forms/word';

const bufferOf = (path: string): ArrayBuffer => {
  const file = gunzipSync(readFileSync(path));
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;
};

describe('arch', () => {
  it('is full width at the springing and closes at the apex', () => {
    expect(halfWidthAt(0)).toBeCloseTo(1);
    expect(halfWidthAt(1)).toBeCloseTo(0);
  });
  it('runs from springing to springing through the apex', () => {
    const points = archPoints(12);
    expect(points[0]).toEqual([-1, 0]);
    expect(points.at(-1)).toEqual([1, 0]);
    expect(Math.max(...points.map((p) => p[1]))).toBeCloseTo(APEX);
  });
  it('writes a closed doorway path and survives a zero width', () => {
    expect(doorwayPath(100, 200, 50, 1)).toMatch(/^M50\.00 200\.00V150\.00A80\.00.*Z$/);
    expect(doorwayPath(100, 200, -5, 1)).not.toContain('NaN');
  });
});

describe('shareSegments', () => {
  it('uses every segment and gives long chords more', () => {
    const shares = shareSegments([1, 1, 8], 100);
    expect(shares.reduce((a, b) => a + b, 0)).toBe(100);
    expect(shares[2]).toBeGreaterThan(70);
  });
  it('refuses more chords than segments', () => {
    expect(() => shareSegments([1, 1, 1], 2)).toThrow(RangeError);
    expect(() => shareSegments([], 2)).toThrow(RangeError);
  });
  it('copes with zero-length chords', () => {
    expect(shareSegments([0, 0], 9).reduce((a, b) => a + b, 0)).toBe(9);
  });
});

describe('gridOrder', () => {
  it('is a permutation', () => {
    const random = randomFrom(3);
    const xs = Float32Array.from({ length: 1000 }, random);
    const ys = Float32Array.from({ length: 1000 }, random);
    expect(new Set(gridOrder(xs, ys, 10)).size).toBe(1000);
  });
});

describe('forms', () => {
  const forms = { ...DRAWN, word: () => drawWord(bufferOf('src/data/word.bin')), city: () => readCity(bufferOf('src/data/city.bin'), meta.unitsPerMetre).form };
  it.each(Object.entries(forms))('%s has the exact count and only finite, sane numbers', (_name, draw) => {
    const { a, b } = draw();
    expect(a.length).toBe(SEGMENTS * 4);
    expect(b.length).toBe(SEGMENTS * 4);
    let worst = 0;
    let valid = true;
    for (let i = 0; i < a.length; i++) {
      valid &&= Number.isFinite(a[i]!) && Number.isFinite(b[i]!);
      if (i % 4 < 3) worst = Math.max(worst, Math.abs(a[i]!), Math.abs(b[i]!));
      if (i % 4 === 3) valid &&= a[i]! > 0 && b[i]! > 0 && b[i]! <= 3;
    }
    expect(valid).toBe(true);
    expect(worst).toBeLessThan(50);
  });
  it.each([
    ['boat', [7, 6, 2]],
    ['hull', [7, 2, 2]],
    ['passage', [40, 1.8, 2.5]],
    ['orion', [8, 4, 4]],
    ['enclave', [10, 5, 5]],
  ] as const)('spreads %s over its full size', (name, least) => {
    const { a } = DRAWN[name]();
    least.forEach((size, axis) => {
      const values = a.filter((_, i) => i % 4 === axis);
      expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(size);
    });
  });
  it('refuses a stroke with a missing coordinate', () => {
    expect(() => drawForm([{ points: [[0, 0, 0], [Number.NaN, 1, 0]], weight: 1, shade: 1 }])).toThrow(RangeError);
  });
  it('draws the same thing every time', () => {
    expect(DRAWN.boat().a).toEqual(DRAWN.boat().a);
  });
  it('keeps an L-shaped stroke continuous', () => {
    const { a, b } = drawForm([{ points: [[0, 0, 0], [1, 0, 0], [1, 1, 0]], weight: 1, shade: 1 }]);
    let length = 0;
    for (let i = 0; i < SEGMENTS; i++) length += Math.hypot(b[i * 4]! - a[i * 4]!, b[i * 4 + 1]! - a[i * 4 + 1]!);
    expect(length).toBeCloseTo(2, 2);
  });
});

describe('register diagrams', () => {
  it.each([['Suncity Orion', ORION, 64], ['Royal Enclave', ENCLAVE, 197]])('%s lights one window for each unit', (_n, estate, units) => {
    expect(estate.units).toBe(units);
    expect(panesOf(estate)).toHaveLength(units);
  });
  it('gives Royal Enclave the registered floor counts', () => {
    expect(ENCLAVE.blocks.map((b) => b.floors)).toEqual([8, 11, 12]);
  });
});

describe('readCity', () => {
  it('rejects data it does not know', () => {
    expect(() => readCity(new ArrayBuffer(0), 1)).toThrow(RangeError);
    expect(() => readCity(new ArrayBuffer(64), 1)).toThrow(TypeError);
  });
  it('rejects a truncated file', () => {
    expect(() => readCity(bufferOf('src/data/city.bin').slice(0, 5000), 1)).toThrow(RangeError);
  });
  it('rejects lines whose points are missing', () => {
    const file = new NumberWriter().list([0x324b4e]).list([3 * 4]).track([1, 2]).track([1, 2]).bytes();
    expect(() => readCity(file.buffer as ArrayBuffer, 1)).toThrow('without points');
  });
  it('keeps every street: the pieces are as long together as the streets on the map', () => {
    const { form } = readCity(bufferOf('src/data/city.bin'), meta.unitsPerMetre);
    let km = 0;
    let longest = 0;
    for (let i = 0; i < SEGMENTS * 4; i += 4) {
      const length = Math.hypot(form.b[i]! - form.a[i]!, form.b[i + 2]! - form.a[i + 2]!);
      km += length;
      longest = Math.max(longest, length);
    }
    // Straightening bends by up to 2 m loses a little.
    expect(km / meta.km).toBeGreaterThan(0.98);
    expect(km / meta.km).toBeLessThanOrEqual(1.001);
    expect(longest).toBeLessThan(0.2);
  });
  it('lays streets flat, north up, and tells apart lanes and highways', () => {
    const { form } = readCity(bufferOf('src/data/city.bin'), meta.unitsPerMetre);
    expect(form.a.every((value, i) => i % 4 !== 1 || value === 0)).toBe(true);
    expect(new Set(form.a.filter((_, i) => i % 4 === 3)).size).toBe(4);
  });
  it('fills water without bridging dry land', () => {
    const { water, waterIndex, shore, shoreDepth } = readCity(bufferOf('src/data/city.bin'), meta.unitsPerMetre);
    const cell = 0.25;
    const wet = new Set<string>();
    shoreDepth.forEach((_, i) => {
      for (const [x, z] of [[shore[i * 4]!, shore[i * 4 + 1]!], [shore[i * 4 + 2]!, shore[i * 4 + 3]!]] as const) {
        for (const dx of [-1, 0, 1]) for (const dz of [-1, 0, 1]) wet.add(`${Math.round(x / cell) + dx},${Math.round(z / cell) + dz}`);
      }
    });
    // A shore or shore line is never far from the middle of a triangle, unless the triangle spans dry land.
    let stray = 0;
    for (let i = 0; i < waterIndex.length; i += 3) {
      const [x, z] = [0, 1].map((axis) => [0, 1, 2].reduce((sum, k) => sum + water[waterIndex[i + k]! * 2 + axis]! / 3, 0));
      if (!wet.has(`${Math.round(x! / cell)},${Math.round(z! / cell)}`)) stray++;
    }
    expect(stray / (waterIndex.length / 3)).toBeLessThan(0.01);
  });
  it('covers Bhiwandi with water, shore lines and reach', () => {
    const city = readCity(bufferOf('src/data/city.bin'), meta.unitsPerMetre);
    expect(city.waterIndex.length % 3).toBe(0);
    expect(Math.max(...city.waterIndex)).toBeLessThan(city.water.length / 2);
    expect(city.shore.length / 4).toBe(city.shoreDepth.length);
    expect(Math.min(...city.reach)).toBeLessThan(0.02);
    expect(Math.max(...city.reach)).toBeCloseTo(1, 1);
  });
  it('refuses a broken word file', () => {
    const broken = new NumberWriter().list([10]).list([9]).track([1, 2]).track([1, 2]).bytes();
    expect(() => drawWord(broken.buffer as ArrayBuffer)).toThrow(RangeError);
  });
});
