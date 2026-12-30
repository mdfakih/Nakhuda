import { misfits, roomForDrawing } from './fit';
import { expect, goTo, openMoving, test } from './helpers';

/**
 * Sizes are what the page really gets: the screen without the browser's own bars. A phone sold as 360 x 640 shows a page
 * 512 high, and a full HD laptop at 150% scaling shows one of 1280 x 585.
 */
const SCREENS = [
  ['folded phone', 280, 620],
  ['newer folded phone', 344, 750],
  ['low-cost phone', 360, 512],
  ['iPhone SE', 375, 553],
  ['iPhone', 390, 664],
  ['large phone', 430, 780],
  ['tablet, upright', 768, 954],
  ['unfolded phone', 884, 1000],
  ['small tablet, sideways', 960, 490],
  ['netbook', 1024, 500],
  ['tablet, sideways', 1180, 720],
  ['full HD laptop at 150%', 1280, 585],
  ['older laptop', 1366, 625],
  ['full HD', 1920, 950],
  ['QHD', 2560, 1300],
  ['ultrawide', 3440, 1300],
  ['4K', 3840, 1900],
  ['monitor, upright', 1080, 1800],
] as const;

/** Browsers other than Chrome check the shapes where layouts are tightest. */
const TIGHT = new Set([360, 375, 960, 1280]);

const PLACES = [['hero', 0], ['name', 0.55], ['hull', 0.3], ['hull', 0.8], ['passage', 1], ['orion', 0.7], ['enclave', 0.7], ['stages', 0.075], ['stages', 0.44], ['stages', 0.93], ['conditions', 0.5]] as const;

/** Too short for pinned scenes. These get the still page. */
const SMALL = [
  ['feature phone', 240, 294],
  ['iPhone 5', 320, 454],
  ['phone, sideways', 740, 320],
] as const;

for (const [name, width, height] of SMALL) {
  test(`the still page fits a ${name}, ${width} x ${height}`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'The size is set here, so one Chrome is enough');
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'off');
    for (const scene of ['hero', 'orion', 'stages', 'conditions', 'practice', 'contact']) {
      await page.locator(`[data-scene="${scene}"]`).scrollIntoViewIfNeeded();
      expect.soft((await misfits(page)).filter((m) => !/cut off|header/.test(m)), scene).toEqual([]);
    }
  });
}

test.describe('every scene fits', () => {
  test.skip(({ isMobile }) => isMobile, 'The sizes are set here, so one Chrome is enough');

  for (const [name, width, height] of SCREENS) {
    test(`${name}, ${width} x ${height}`, async ({ page, browserName }) => {
      test.skip(browserName !== 'chromium' && !TIGHT.has(width), 'Checked in Chrome');
      // Eight million pixels keep a small graphics chip busy, more so with other tests beside it.
      if (width > 3000) test.slow();
      await page.setViewportSize({ width, height });
      await openMoving(page, '/', { asked: true });
      for (const [scene, progress] of PLACES) {
        await goTo(page, scene, progress);
        expect.soft(await misfits(page), `${scene} ${progress}`).toEqual([]);
        if (width < height && ['name', 'hull', 'orion', 'enclave', 'stages'].includes(scene)) {
          expect.soft(await roomForDrawing(page, scene), `room for the drawing at ${scene} ${progress}`).toBeGreaterThan(height * 0.2);
        }
      }
      // The other side of a card is the longest text on the smallest ground.
      for (const scene of ['orion', 'enclave']) {
        await goTo(page, scene, 0.7);
        await page.locator(`[data-scene="${scene}"]`).getByRole('button', { name: 'Turn over for the register entry' }).click();
        await page.waitForTimeout(1100);
        expect.soft(await misfits(page), `${scene}, turned over`).toEqual([]);
      }
    });
  }
});
