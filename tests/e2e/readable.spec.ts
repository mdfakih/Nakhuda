import type { Page } from '@playwright/test';
import { PRESETS } from '../../src/theme/presets';
import { expect, expectAccessible, goTo, openMoving, test, wearing } from './helpers';

/**
 * Text in motion stands on a canvas, and axe cannot see what a canvas shows. So this measures it: note where each
 * word is and its colour, take the page away, and compare the colour with the pixels that were behind the word.
 */
interface Word {
  readonly text: string;
  readonly colour: readonly [number, number, number];
  /** WCAG 1.4.3: 3 for large text, 4.5 for the rest. */
  readonly needs: number;
  readonly box: readonly [x: number, y: number, width: number, height: number];
}

const wordsOnScreen = (page: Page): Promise<Word[]> =>
  page.evaluate(() => {
    const words: Word[] = [];
    const rgb = (value: string): number[] => value.match(/[\d.]+/g)!.map(Number);
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const element = node.parentElement!;
      const text = node.textContent!.trim();
      if (!text || element.closest('.visually-hidden, noscript, script, option, [aria-hidden="true"], [inert]')) continue;
      let solid = false;
      let opacity = 1;
      for (let e: Element | null = element; e && e !== document.body; e = e.parentElement) {
        const style = getComputedStyle(e);
        opacity *= Number(style.opacity);
        if (style.visibility === 'hidden' || style.display === 'none' || style.clipPath.startsWith('inset(50%')) opacity = 0;
        const ground = rgb(style.backgroundColor);
        if ((ground[3] ?? 1) > 0.9 || style.backgroundImage !== 'none') solid = true;
      }
      if (solid || opacity < 0.95) continue;
      const style = getComputedStyle(element);
      const size = parseFloat(style.fontSize);
      const [r, g, b, alpha = 1] = rgb(style.color) as [number, number, number, number?];
      // The large name is clear in the page: the canvas draws it.
      if (alpha === 0) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const line of range.getClientRects()) {
        if (line.top < 0 || line.bottom > innerHeight || line.width < 4) continue;
        words.push({ text: text.slice(0, 40), colour: [r, g, b], needs: size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700) ? 3 : 4.5, box: [line.x, line.y, line.width, line.height] });
      }
    }
    return words;
  });

/** For each word, the contrast that all but the worst twentieth of the pixels behind it reach. */
const contrastBehind = (page: Page, picture: string, words: readonly Word[]): Promise<number[]> =>
  page.evaluate(
    async ([source, list]) => {
      const image = await createImageBitmap(new Blob([Uint8Array.from(atob(source), (c) => c.charCodeAt(0))], { type: 'image/png' }));
      const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
      const context = canvas.getContext('2d', { willReadFrequently: true })!;
      context.drawImage(image, 0, 0);
      const linear = (v: number): number => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
      const luminance = (r: number, g: number, b: number): number => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
      const scale = image.width / innerWidth;
      return list.map(({ colour, box }) => {
        const [x, y, width, height] = box.map((v) => Math.round(v * scale)) as [number, number, number, number];
        const { data } = context.getImageData(x, y, Math.max(1, width), Math.max(1, height));
        const ink = luminance(...colour);
        const ratios: number[] = [];
        for (let i = 0; i < data.length; i += 4) {
          const ground = luminance(data[i]!, data[i + 1]!, data[i + 2]!);
          ratios.push((Math.max(ink, ground) + 0.05) / (Math.min(ink, ground) + 0.05));
        }
        ratios.sort((a, b) => a - b);
        return ratios[Math.floor(ratios.length * 0.05)]!;
      });
    },
    [picture, words] as const,
  );

/** Leaves only the canvas in sight. A constructed style sheet is the one kind the site's own policy lets a test add. */
const showCanvasOnly = (page: Page, only: boolean): Promise<void> =>
  page.evaluate((hide) => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync('body * { visibility: hidden !important; transition: none !important } #chart { visibility: visible !important }');
    document.adoptedStyleSheets = hide ? [sheet] : [];
  }, only);

const LEGS = [
  [['hero', 0], ['name', 0.55], ['hull', 0.32], ['hull', 0.82]],
  [['passage', 1], ['orion', 0.7], ['enclave', 0.7], ['stages', 0.21]],
  [['conditions', 0.5], ['practice', 0.8], ['practice', 1]],
  [['contact', 0.2], ['contact', 0.35], ['contact', 0.55], ['contact', 1]],
] as const;

/** Words that do not stand out from the drawing behind them, at one place after another. */
async function expectReadable(page: Page, places: readonly (readonly [scene: string, progress: number])[]): Promise<void> {
  for (const [scene, progress] of places) {
    await goTo(page, scene, progress);
    const words = await wordsOnScreen(page);
    await showCanvasOnly(page, true);
    const picture = (await page.screenshot()).toString('base64');
    await showCanvasOnly(page, false);
    const contrast = await contrastBehind(page, picture, words);
    const weak = words.flatMap(({ text, needs }, n) => (contrast[n]! < needs ? [`"${text}" ${contrast[n]!.toFixed(2)} of ${needs}`] : []));
    expect.soft(weak, `${scene} ${progress}`).toEqual([]);
  }
}

for (const leg of LEGS) {
  test(`text stands out from the drawing at ${leg.map(([scene, progress]) => `${scene} ${progress}`).join(', ')}`, async ({ page }) => {
    await openMoving(page, '/', { asked: true });
    await expectReadable(page, leg);
  });
}

for (const { name, picks } of PRESETS.slice(1)) {
  test(`text stands out from the drawing in the theme ${name}`, async ({ page }) => {
    await wearing(page, picks);
    await openMoving(page, '/', { asked: true });
    await expectReadable(page, [['hero', 0], ['hull', 0.32], ['orion', 0.7], ['stages', 0.21], ['conditions', 0.5], ['contact', 0.55]]);
  });
}

test('the moving page has no accessibility faults by day or by night', async ({ page }) => {
  await openMoving(page, '/', { asked: true });
  await expectAccessible(page);
  await goTo(page, 'contact', 1);
  await expectAccessible(page);
});
