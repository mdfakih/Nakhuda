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

test('the whole name and the map credit leave together on scroll', async ({ page }) => {
  await openMoving(page, '/', { asked: true });
  const leaving = [page.locator('.wordmark-rest'), page.locator('.hero .credit')];
  await goTo(page, 'hero', 0);
  for (const text of leaving) await expect(text).toHaveCSS('opacity', '1');
  // By now the canvas has let the large name crumble.
  await goTo(page, 'hero', 0.5);
  for (const text of leaving) await expect(text).toHaveCSS('opacity', '0');
});

/** Share of dark points on the canvas in a strip above the Latin name. The map is light there until the surface is parted. */
const darkAboveName = (page: Page): Promise<number> =>
  page.evaluate(async () => {
    const chart = document.querySelector<HTMLCanvasElement>('#chart')!;
    const name = document.querySelector('#wordmark')!.getBoundingClientRect();
    const scale = chart.width / innerWidth;
    const copy = Object.assign(document.createElement('canvas'), { width: 60, height: 8 });
    const context = copy.getContext('2d')!;
    // An idle page draws every other frame, and the canvas is empty in between.
    for (let tries = 0; tries < 10; tries++) {
      await new Promise(requestAnimationFrame);
      context.drawImage(chart, name.left * scale, (name.top - name.height * 0.3) * scale, name.width * scale, name.height * 0.25 * scale, 0, 0, 60, 8);
      const { data } = context.getImageData(0, 0, 60, 8);
      if (data[3] === 255) return data.reduce((dark, value, i) => dark + (i % 4 === 0 && value < 90 ? 1 : 0), 0) / (60 * 8);
    }
    throw new Error('The canvas stayed empty');
  });

test('one swipe across the name uncovers the Urdu behind it, and the surface closes again', async ({ page }) => {
  await openMoving(page, '/', { asked: true });
  const name = (await page.locator('#wordmark').boundingBox())!;
  const middle = name.y + name.height / 2;
  await page.mouse.move(name.x + 4, middle);
  // On a busy computer the page may have begun to show it by itself. A pointer ends that.
  await page.waitForTimeout(400);
  await expect.poll(() => darkAboveName(page), { timeout: 8000 }).toBeLessThan(0.25);
  await page.mouse.move(name.x + name.width - 4, middle, { steps: 14 });
  await expect.poll(() => darkAboveName(page), { intervals: [50] }).toBeGreaterThan(0.6);
  await expect.poll(() => darkAboveName(page), { timeout: 8000 }).toBeLessThan(0.25);
});

/** One finger across the name, left to right, sent through the Chrome debugger. */
async function swipeName(page: Page): Promise<void> {
  const name = (await page.locator('#wordmark').boundingBox())!;
  const y = name.y + name.height / 2;
  const debug = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x?: number) => debug.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y }] });
  await touch('touchStart', name.x + 20);
  for (let i = 1; i <= 16; i++) await touch('touchMove', name.x + 20 + i * 19);
  await touch('touchEnd');
}

/** The strongest that the ring for a finger shows within so many milliseconds. */
const strongestRing = (page: Page, milliseconds: number): Promise<number> =>
  page.evaluate(
    (length) =>
      new Promise<number>((resolve) => {
        const ring = document.querySelector('.finger')!;
        const start = performance.now();
        let most = 0;
        const look = (): void => {
          most = Math.max(most, Number(getComputedStyle(ring).opacity));
          if (performance.now() - start < length) requestAnimationFrame(look);
          else resolve(most);
        };
        look();
      }),
    milliseconds,
  );

test('a touch screen is told and shown that the name can be swiped, a mouse is not', async ({ page, isMobile }) => {
  await openMoving(page, '/', { asked: true });
  await expect(page.getByText('Swipe across the name to read it in Urdu.')).toBeVisible({ visible: isMobile });
  await expect(page.getByText('Move across the map to see the town at night.')).toBeVisible({ visible: !isMobile });
  if (isMobile) {
    await expect.poll(() => darkAboveName(page), { intervals: [50], timeout: 6000 }).toBeGreaterThan(0.5);
    // The next showing.
    expect(await strongestRing(page, 9500)).toBeGreaterThan(0.5);
  } else {
    await expect(page.locator('.finger')).toBeHidden();
  }
});

test('the name stops showing it once it has been swiped', async ({ page, isMobile, browserName }) => {
  test.skip(!isMobile || browserName !== 'chromium', 'Touch is sent through the Chrome debugger');
  await openMoving(page, '/', { asked: true });
  await page.waitForTimeout(300);
  await swipeName(page);
  await page.waitForTimeout(100);
  // Had it not been noticed, the ring would be back in little more than a second.
  expect(await strongestRing(page, 3500)).toBe(0);
  // Nor does it start again with the motion.
  const toggle = page.locator('#motion-toggle');
  await toggle.click();
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'off');
  await toggle.click();
  await expect(page.locator('html')).toHaveAttribute('data-ready', '', { timeout: 20_000 });
  expect(await strongestRing(page, 3500)).toBe(0);
});

test('a finger that crosses the name does not leave the page', async ({ page, isMobile, browserName }) => {
  test.skip(!isMobile || browserName !== 'chromium', 'Touch is sent through the Chrome debugger');
  await page.goto('/legal/');
  await openMoving(page, '/', { asked: true });
  await page.evaluate(() => addEventListener('pointercancel', () => { document.documentElement.dataset.taken = ''; }));
  await swipeName(page);
  await page.waitForTimeout(800);
  expect(new URL(page.url()).pathname).toBe('/');
  await expect(page.locator('html')).not.toHaveAttribute('data-taken');
});

test('a page that has been zoomed in can be moved sideways over the name', async ({ page, isMobile, browserName }) => {
  test.skip(!isMobile || browserName !== 'chromium', 'The zoom is set through the Chrome debugger');
  await openMoving(page, '/', { asked: true });
  const pin = page.locator('.hero .pin');
  await expect(pin).toHaveCSS('touch-action', 'pan-y pinch-zoom');
  const debug = await page.context().newCDPSession(page);
  await debug.send('Emulation.setPageScaleFactor', { pageScaleFactor: 2 });
  await expect(pin).toHaveCSS('touch-action', 'auto');
  await debug.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 });
  await expect(pin).toHaveCSS('touch-action', 'pan-y pinch-zoom');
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
