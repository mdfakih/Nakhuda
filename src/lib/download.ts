/**
 * Data files are packed with gzip by the scripts that make them. Web hosts compress text, but most send a .bin file as
 * it is, and packed the map is half the size.
 */
export async function unpack(data: ArrayBuffer): Promise<ArrayBuffer> {
  const [first, second] = new Uint8Array(data, 0, Math.min(2, data.byteLength));
  const isGzip = first === 0x1f && second === 0x8b;
  // Some hosts recognise the format and let the browser unpack it on the way.
  if (!isGzip) return data;
  return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

declare global {
  /** Files that public/boot.js has already asked for, by address. */
  var earlyAnswers: Readonly<Record<string, Promise<Response>>> | undefined;
}

/** An answer can be read only once, so it is handed out only once. */
function takeEarly(path: string): Promise<Response> | undefined {
  const { [path]: answer, ...others } = globalThis.earlyAnswers ?? {};
  globalThis.earlyAnswers = others;
  return answer;
}

async function read(path: string, answer: Promise<Response>): Promise<ArrayBuffer> {
  const response = await answer;
  if (!response.ok) throw new Error(`${path} answered ${response.status}`);
  return unpack(await response.arrayBuffer());
}

/** Tries twice: a phone on the move loses its connection now and then. */
export function download(path: string): Promise<ArrayBuffer> {
  return read(path, takeEarly(path) ?? fetch(path)).catch(() => read(path, fetch(path)));
}
