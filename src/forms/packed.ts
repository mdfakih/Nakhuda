/** Reads lists of whole numbers packed by scripts/lib/packing.mjs, in the order they were written. */
export class PackedReader {
  readonly #bytes: Uint8Array;
  #at = 0;

  constructor(buffer: ArrayBuffer) {
    this.#bytes = new Uint8Array(buffer);
  }

  get done(): boolean {
    return this.#at === this.#bytes.length;
  }

  /** Seven bits a byte, lowest first. The top bit says that more follow. */
  #number(): number {
    let value = 0;
    let scale = 1;
    for (;;) {
      const byte = this.#bytes[this.#at++];
      if (byte === undefined) throw new RangeError('The drawing data ends too early');
      value += (byte & 127) * scale;
      if (byte < 128) return value;
      scale *= 128;
    }
  }

  list(): Int32Array {
    const length = this.#number();
    if (length > this.#bytes.length - this.#at) throw new RangeError(`${length} numbers do not fit in the rest of the drawing data`);
    const values = new Int32Array(length);
    for (let i = 0; i < length; i++) {
      const packed = this.#number();
      values[i] = packed % 2 ? -(packed + 1) / 2 : packed / 2;
    }
    return values;
  }

  /** A list stored as the step from each value to the next. */
  track(): Int32Array {
    const values = this.list();
    for (let i = 1; i < values.length; i++) values[i]! += values[i - 1]!;
    return values;
  }
}
