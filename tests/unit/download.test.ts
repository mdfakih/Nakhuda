import { gzipSync } from 'node:zlib';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { download, unpack } from '../../src/lib/download';

const bytes = (...values: number[]): ArrayBuffer => new Uint8Array(values).buffer;
const packed = (data: ArrayBuffer): ArrayBuffer => new Uint8Array(gzipSync(new Uint8Array(data))).buffer;

afterEach(() => vi.unstubAllGlobals());

describe('unpack', () => {
  it('unpacks gzip', async () => {
    const data = new Uint8Array(100_000).map((_, i) => i % 251).buffer;
    expect(new Uint8Array(await unpack(packed(data)))).toEqual(new Uint8Array(data));
  });

  it('leaves data alone that the host has already unpacked', async () => {
    const data = bytes(1, 2, 3, 4);
    expect(await unpack(data)).toBe(data);
    expect((await unpack(bytes())).byteLength).toBe(0);
  });

  it('rejects a file that was cut short', async () => {
    await expect(unpack(packed(new ArrayBuffer(5000)).slice(0, 20))).rejects.toThrow();
  });
});

describe('download', () => {
  it('fetches and unpacks', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(packed(bytes(7, 8, 9)))));
    expect([...new Uint8Array(await download('/data/x.bin'))]).toEqual([7, 8, 9]);
  });

  it('names the file when the host does not have it', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 404 })));
    await expect(download('/data/x.bin')).rejects.toThrow('/data/x.bin answered 404');
  });

  it('takes the answer that public/boot.js has already asked for, and only once', async () => {
    const asked = vi.fn(() => Promise.resolve(new Response(new Uint8Array([4]))));
    vi.stubGlobal('fetch', asked);
    vi.stubGlobal('earlyAnswers', { '/data/x.bin': Promise.resolve(new Response(new Uint8Array([1, 2]))) });
    expect([...new Uint8Array(await download('/data/x.bin'))]).toEqual([1, 2]);
    expect(asked).not.toHaveBeenCalled();
    // An answer can be read once. Motion that is started again needs a new one.
    expect([...new Uint8Array(await download('/data/x.bin'))]).toEqual([4]);
  });

  it('asks once more when an answer was lost on the way', async () => {
    const lost = (): Promise<Response> => Promise.reject(new TypeError('Failed to fetch'));
    const asked = vi.fn(async () => new Response(new Uint8Array([4])));
    vi.stubGlobal('fetch', asked);
    vi.stubGlobal('earlyAnswers', { '/data/x.bin': lost() });
    expect([...new Uint8Array(await download('/data/x.bin'))]).toEqual([4]);
    asked.mockImplementationOnce(lost);
    expect([...new Uint8Array(await download('/data/x.bin'))]).toEqual([4]);
    asked.mockImplementation(lost);
    await expect(download('/data/x.bin')).rejects.toThrow('Failed to fetch');
  });
});
