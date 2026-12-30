/** The widths that scripts/build-pictures.mjs makes. */
export type SheetWidth = 720 | 1024 | 1448;

async function fetchDrawing(path: string, signal: AbortSignal): Promise<ImageBitmap> {
  const response = await fetch(path, { signal });
  if (!response.ok) throw new Error(`${path} answered ${response.status}`);
  return createImageBitmap(await response.blob());
}

/**
 * Fetches the stage drawings one at a time and decodes them off the main thread, so scrolling never waits for them.
 * A sheet whose drawing does not arrive stays blank, and its text still explains the stage.
 */
export async function loadDrawings(count: number, width: SheetWidth, signal: AbortSignal, put: (index: number, picture: ImageBitmap) => void): Promise<void> {
  for (let i = 0; i < count && !signal.aborted; i++) {
    const sheet = `/drawings/stage-${i + 1}`;
    try {
      // The second is for browsers that cannot read the first.
      const picture = await fetchDrawing(`${sheet}-${width}.avif`, signal).catch(() => fetchDrawing(`${sheet}.png`, signal));
      await new Promise(requestAnimationFrame);
      if (!signal.aborted) put(i, picture);
      picture.close();
    } catch (error) {
      if (!signal.aborted) console.warn(`Drawing ${i + 1} did not load`, error);
    }
  }
}
