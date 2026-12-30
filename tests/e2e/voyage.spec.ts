import type { Page } from '@playwright/test';
import { expect, goTo, openMoving, test } from './helpers';

const VOYAGE = [
  [['hero', 0], ['name', 0.55], ['hull', 0.3], ['hull', 0.8]],
  [['passage', 0.6], ['passage', 1], ['orion', 0.7], ['enclave', 0.7]],
  [['stages', 0.21], ['conditions', 0.5], ['practice', 1], ['contact', 1]],
] as const;

/** The mix of colours on the canvas, coarse enough that small movements do not change it. */
const mixOfColours = (page: Page): Promise<string> =>
  page.evaluate(async () => {
    const copy = Object.assign(document.createElement('canvas'), { width: 48, height: 27 });
    const context = copy.getContext('2d')!;
    await new Promise(requestAnimationFrame);
    context.drawImage(document.querySelector<HTMLCanvasElement>('#chart')!, 0, 0, 48, 27);
    const { data } = context.getImageData(0, 0, 48, 27);
    const seen = new Set<number>();
    for (let i = 0; i < data.length; i += 4) seen.add(((data[i]! >> 5) << 6) | ((data[i + 1]! >> 5) << 3) | (data[i + 2]! >> 5));
    return [...seen].sort((a, b) => a - b).join();
  });

for (const leg of VOYAGE) {
  test(`draws ${leg.map(([scene, progress]) => `${scene} ${progress}`).join(', ')}`, async ({ page }) => {
    await openMoving(page, '/', { asked: true });
    const pictures = new Set<string>();
    for (const [scene, progress] of leg) {
      await goTo(page, scene, progress);
      const colours = await mixOfColours(page);
      expect(colours.split(',').length, `${scene} has a drawing`).toBeGreaterThan(1);
      pictures.add(colours);
    }
    expect(pictures.size).toBeGreaterThan(2);
  });
}

test('keeps text readable by assistive technology before its scene arrives', async ({ page }) => {
  await openMoving(page, '/', { asked: true });
  for (const name of ['A nakhuda is the master of a vessel.', 'Work on the public register', 'Suncity Orion', 'Royal Enclave', 'Completion', 'The practice', 'Start with the plot']) {
    await expect(page.getByRole('heading', { name, exact: true })).toHaveCount(1);
  }
  // The number on screen counts up. The one that is read out is final.
  await expect(page.locator('.record-count').first()).toMatchAriaSnapshot(`
    - paragraph:
      - strong: "64"
      - text: homes in two wings
  `);
});

test('Tab brings a hidden panel into view', async ({ page }) => {
  await openMoving(page, '/', { asked: true });
  const turn = page.getByRole('button', { name: 'Turn over for the register entry' }).first();
  await turn.focus();
  await expect(turn).toBeInViewport();
  await expect(page.locator('.record-slot').first()).toHaveCSS('opacity', '1');
});

test('a register card turns over and back', async ({ page }) => {
  await openMoving(page, '/', { asked: true });
  await goTo(page, 'orion', 0.7);
  const card = page.locator('[data-flip]').first();
  await expect(card.locator('.record-back')).toHaveJSProperty('inert', true);
  await card.getByRole('button', { name: 'Turn over for the register entry' }).click();
  await expect(card.locator('.record-front')).toHaveJSProperty('inert', true);
  await expect(card.getByRole('button', { name: 'Turn back' })).toBeFocused();
  await expect(card.getByText('P51700008247')).toBeVisible();
  await page.waitForTimeout(1100);
  await card.getByRole('button', { name: 'Turn back' }).click();
  await expect(card.getByRole('button', { name: 'Turn over for the register entry' })).toBeFocused();
});

test('a building turns when it is dragged and runs on', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Playwright has no touch drag; the unit tests cover the handler');
  await openMoving(page, '/', { asked: true });
  await goTo(page, 'orion', 0.75);
  const clip = { x: 760, y: 120, width: 560, height: 560 };
  const before = await page.screenshot({ clip });
  await page.mouse.move(1000, 420);
  await page.mouse.down();
  await page.mouse.move(1180, 420, { steps: 8 });
  await page.mouse.up();
  const during = await page.screenshot({ clip });
  await page.waitForTimeout(500);
  const after = await page.screenshot({ clip });
  expect(during.equals(before)).toBe(false);
  expect(after.equals(during)).toBe(false);
});

test('the drum answers buttons and arrow keys', async ({ page }) => {
  await openMoving(page, '/', { asked: true });
  await goTo(page, 'conditions', 0.5);
  const status = page.locator('#ring-status');
  const first = await status.textContent();
  await page.getByRole('button', { name: 'Next condition' }).click();
  await expect(status).not.toHaveText(first!);
  // Safari does not focus a button that is clicked.
  await page.getByRole('button', { name: 'Next condition' }).focus();
  await page.keyboard.press('ArrowLeft');
  await expect(status).toHaveText(first!);
});

test('menu links pass through the arch and land on the section', async ({ page, isMobile }) => {
  await openMoving(page, '/', { asked: true });
  if (isMobile) await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Contact' }).click();
  await expect(page.getByRole('heading', { name: 'Start with the plot' })).toBeFocused();
  await expect(page.getByRole('heading', { name: 'Start with the plot' })).toBeInViewport();
  await expect(page).toHaveURL(/#contact$/);
  await expect(page.locator('#curtain')).toBeHidden();
});

test('opens at a linked section', async ({ page }) => {
  await openMoving(page, '/#practice');
  await expect(page.getByRole('heading', { name: 'The practice' })).toBeInViewport();
});

test('motion can be paused, and the choice is kept', async ({ page }) => {
  await openMoving(page);
  await goTo(page, 'orion', 0.7);
  await page.getByRole('button', { name: 'Pause motion' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'off');
  await expect(page.getByRole('heading', { name: 'Suncity Orion', exact: true })).toBeInViewport();
  await expect(page.locator('[data-count="orion"]')).toHaveText('64');
  await expect(page.locator('main [style]')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'off');
  await page.getByRole('button', { name: 'Play motion' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-ready', '', { timeout: 20_000 });
});

test('pausing at night leaves nothing of the night behind', async ({ page }) => {
  await openMoving(page);
  await goTo(page, 'contact', 1);
  await expect(page.locator('html')).toHaveAttribute('data-night', '');
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#0b2a33');
  await page.getByRole('button', { name: 'Pause motion' }).click();
  await expect(page.locator('html')).not.toHaveAttribute('data-night', '');
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#f0d788');
  await expect(page.locator('.site-header')).not.toHaveAttribute('style', /./);
  await expect(page.locator('.site-header[data-tone], .site-header [data-tone]')).toHaveCount(0);
  await expect(page.locator('[data-scene="orion"]')).toHaveAttribute('data-tone', 'day');
  await expect(page.locator('[data-scene="enclave"]')).toHaveAttribute('data-tone', 'night');
});

test('falls back to the still page when the graphics context is lost', async ({ page }) => {
  await openMoving(page);
  await page.evaluate(() => document.querySelector<HTMLCanvasElement>('#chart')!.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext());
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'off');
  await expect(page.getByRole('heading', { name: 'A nakhuda is the master of a vessel.' })).toBeVisible();
});
