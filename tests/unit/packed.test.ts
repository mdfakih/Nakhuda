import { describe, expect, it } from 'vitest';
import { NumberWriter, nearestFirst } from '../../scripts/lib/packing.mjs';
import { PackedReader } from '../../src/forms/packed';

const readerFor = (write: (w: NumberWriter) => void): PackedReader => {
  const writer = new NumberWriter();
  write(writer);
  return new PackedReader(writer.bytes().buffer as ArrayBuffer);
};

describe('packed numbers', () => {
  it('come back as they went in, whatever their size and sign', () => {
    const values = [0, 1, -1, 63, -64, 64, 8191, -8192, 65_535, -70_000, 2_000_000];
    const reader = readerFor((w) => w.list(values).track(values));
    expect([...reader.list()]).toEqual(values);
    expect([...reader.track()]).toEqual(values);
    expect(reader.done).toBe(true);
  });

  it('take one byte each while they are small', () => {
    const steady = Array.from({ length: 1000 }, (_, i) => 5000 + i * 3);
    const writer = new NumberWriter().track(steady);
    expect(writer.bytes().length).toBeLessThan(1010);
  });

  it('allow an empty list', () => {
    expect([...readerFor((w) => w.list([])).list()]).toEqual([]);
  });

  it('refuse a file that was cut short', () => {
    const bytes = new NumberWriter().list([1, 2, 3, 4, 5]).bytes();
    expect(() => new PackedReader(bytes.slice(0, 3).buffer as ArrayBuffer).list()).toThrow(RangeError);
    expect(() => new PackedReader(new ArrayBuffer(0)).list()).toThrow(RangeError);
  });

  it('refuse a length that the file cannot hold, before making room for it', () => {
    const bytes = Uint8Array.from([255, 255, 255, 255, 7, 1]);
    expect(() => new PackedReader(bytes.buffer).list()).toThrow('2147483647 numbers do not fit');
  });
});

describe('nearestFirst', () => {
  const lines = [
    { name: 'far', points: [[900, 900], [910, 900]] },
    { name: 'first', points: [[0, 0], [10, 0]] },
    { name: 'turned', points: [[30, 0], [11, 0]] },
    { name: 'third', points: [[31, 0], [40, 0]] },
  ];

  it('keeps every line, and starts each one near the end of the last', () => {
    expect(nearestFirst(lines)).toEqual([
      { name: 'first', points: [[0, 0], [10, 0]] },
      { name: 'turned', points: [[11, 0], [30, 0]] },
      { name: 'third', points: [[31, 0], [40, 0]] },
      { name: 'far', points: [[900, 900], [910, 900]] },
    ]);
  });

  it('leaves its input alone', () => {
    nearestFirst(lines);
    expect(lines[2]?.points).toEqual([[30, 0], [11, 0]]);
  });
});
