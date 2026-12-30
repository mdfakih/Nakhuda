import type { Page } from '@playwright/test';
import { expect, goTo, openMoving, test } from './helpers';

const moving = (page: Page) => expect(page.locator('html')).toHaveAttribute('data-ready', '', { timeout: 20_000 });
const still = (page: Page) => expect(page.locator('html')).toHaveAttribute('data-motion', 'off');

for (const [id, heading] of [['work', 'Work on the public register'], ['stages', 'Seven stages, first sketch to finished building'], ['conditions', 'What Bhiwandi asks of a building'], ['contact', 'Start with the plot']] as const) {
  test(`a link to #${id} from another page arrives where its text can be read`, async ({ page }) => {
    await page.goto('/privacy/');
    await openMoving(page, `/#${id}`);
    const title = page.getByRole('heading', { name: heading, exact: true });
    await expect(title).toBeInViewport({ ratio: 1 });
    await expect
      .poll(() => title.evaluate((e) => {
        const clip = getComputedStyle(document.querySelector('#gate-view')!).clipPath;
        const hidden = e.closest('#gate-view') && clip.startsWith('inset');
        const shown = e.closest<HTMLElement>('[data-show]');
        return !hidden && (!shown || Number(getComputedStyle(shown).opacity) > 0.95);
      }))
      .toBe(true);
  });
}

test('arriving straight at the stages still brings all seven drawings', async ({ page }) => {
  const drawings = new Set<string>();
  page.on('response', (response) => {
    const [, number] = /stage-(\d)(-\d+\.avif|\.png)$/.exec(response.url()) ?? [];
    if (response.ok() && number) drawings.add(number);
  });
  await openMoving(page, '/#stages');
  await expect.poll(() => drawings.size).toBe(7);
});

test('coming back to the tab does not move the page', async ({ page }) => {
  await openMoving(page);
  await goTo(page, 'orion', 0.7);
  await page.getByRole('button', { name: 'Turn over for the register entry' }).first().click();
  await goTo(page, 'contact', 1);
  const before = await page.evaluate(() => scrollY);
  // What a browser does when its window gets the focus back: it tells the element that had it.
  await page.evaluate(() => document.activeElement!.dispatchEvent(new FocusEvent('focusin', { bubbles: true })));
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => scrollY)).toBe(before);
});

test('the plumb bob never covers the form', async ({ page }) => {
  for (const [width, height] of [[1024, 768], [390, 844]] as const) {
    await page.setViewportSize({ width, height });
    await openMoving(page);
    await goTo(page, 'contact', 1);
    await page.getByLabel('Where is the plot?').scrollIntoViewIfNeeded();
    await page.waitForTimeout(700);
    const covered = await page.evaluate(() =>
      [...document.querySelectorAll('#brief :is(input, select, textarea)')].filter((field) => {
        const box = field.getBoundingClientRect();
        const y = box.top + box.height / 2;
        return y > 90 && y < innerHeight && document.elementFromPoint(box.right - 6, y) !== field;
      }).map((field) => field.id),
    );
    expect(covered, `${width} px wide`).toEqual([]);
    // A finger that lands on the bob can still scroll the page.
    await expect(page.locator('#plumb-hit')).toHaveCSS('touch-action', 'pan-y');
  }
});

test('turning a phone on its side shows the still page, and turning it back brings the motion back, at the same section', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openMoving(page);
  await goTo(page, 'conditions', 0.5);
  await page.setViewportSize({ width: 844, height: 390 });
  await still(page);
  await expect(page.getByRole('button', { name: /motion/ })).toBeHidden();
  await expect(page.locator('#conditions')).toBeInViewport();
  await page.setViewportSize({ width: 390, height: 844 });
  await moving(page);
  await expect(page.getByRole('heading', { name: 'What Bhiwandi asks of a building' })).toBeInViewport();
});

test('a window that changes width stays at the same scene', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 810 });
  await openMoving(page);
  await goTo(page, 'enclave', 0.7);
  await page.setViewportSize({ width: 1100, height: 640 });
  await page.waitForTimeout(700);
  await expect(page.getByRole('heading', { name: 'Royal Enclave', exact: true })).toBeInViewport();
  await expect(page.locator('.record-slot').nth(1)).toHaveCSS('opacity', '1');
});

test('a window that changes height leaves the form where it is', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openMoving(page);
  await goTo(page, 'contact', 1);
  await page.mouse.wheel(0, 500);
  await page.waitForTimeout(500);
  const place = () => page.evaluate(() => Math.round(document.querySelector('#brief')!.getBoundingClientRect().top));
  const before = await place();
  await page.setViewportSize({ width: 1440, height: 600 });
  await page.waitForTimeout(500);
  expect(Math.abs((await place()) - before)).toBeLessThan(4);
});

test('the bob over the town can be taken hold of on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openMoving(page);
  await goTo(page, 'contact', 1);
  const box = (await page.locator('#plumb-hit').boundingBox())!;
  const id = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.id, [box.x + box.width / 2, box.y + box.height / 2] as const);
  expect(id).toBe('plumb-hit');
});

test('writing in the form is not interrupted when the keyboard shortens the window', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openMoving(page);
  await goTo(page, 'contact', 1);
  await page.getByLabel('Where is the plot?').focus();
  await page.setViewportSize({ width: 390, height: 400 });
  await page.getByRole('button', { name: 'Copy message' }).focus();
  await page.waitForTimeout(900);
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'on');
});

test('motion can be switched on again without losing the place', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByRole('heading', { name: 'What Bhiwandi asks of a building' }).scrollIntoViewIfNeeded();
  await page.evaluate(() => document.querySelector('#conditions')!.scrollIntoView());
  await page.getByRole('button', { name: 'Play motion' }).click();
  await moving(page);
  await expect(page.getByRole('heading', { name: 'What Bhiwandi asks of a building' })).toBeInViewport();
  await page.getByRole('button', { name: 'Pause motion' }).click();
  await still(page);
  await page.getByRole('button', { name: 'Play motion' }).click();
  await moving(page);
  await expect(page.locator('#conditions')).toBeInViewport();
});

test('a page opened on a sideways phone offers no switch that would do nothing, and starts to move once it is upright', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/');
  await still(page);
  await expect(page.getByRole('button', { name: /motion/ })).toBeHidden();
  await page.setViewportSize({ width: 390, height: 844 });
  await moving(page);
});

test('high contrast colours get the still page: the system repaints text, but not the canvas behind it', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'Safari has no such mode');
  await page.emulateMedia({ forcedColors: 'active' });
  await page.goto('/');
  await still(page);
  await expect(page.getByRole('button', { name: /motion/ })).toBeHidden();
});

test('the page prints as a plain document, and moves again afterwards', async ({ page }) => {
  await openMoving(page);
  await goTo(page, 'orion', 0.7);
  await page.evaluate(() => dispatchEvent(new Event('beforeprint')));
  await still(page);
  await expect(page.locator('main [style]')).toHaveCount(0);
  await page.evaluate(() => dispatchEvent(new Event('afterprint')));
  await moving(page);
  await expect(page.getByRole('heading', { name: 'Suncity Orion', exact: true })).toBeInViewport();
});

test('at 400% zoom everything fits the width', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 256 });
  await page.goto('/');
  await still(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});

test('scrolling while the drawings load is not undone', async ({ page }) => {
  let send = (): void => {};
  const held = new Promise<void>((resolve) => { send = resolve; });
  await page.route('**/assets/city-*.bin', async (route) => {
    await held;
    await route.continue();
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByRole('button', { name: 'Play motion' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'on');
  await goTo(page, 'enclave', 0.7);
  const before = await page.evaluate(() => scrollY);
  send();
  await moving(page);
  expect(await page.evaluate(() => scrollY)).toBe(before);
});

test('text takes its place before the map has arrived', async ({ page }) => {
  let send = (): void => {};
  const held = new Promise<void>((resolve) => { send = resolve; });
  await page.route('**/assets/city-*.bin', async (route) => {
    await held;
    await route.continue();
  });
  await page.goto('/');
  await goTo(page, 'hull', 0.3);
  await expect(page.locator('html')).not.toHaveAttribute('data-ready', '');
  const panels = page.locator('[data-scene="hull"] .panel');
  await expect(panels.nth(0)).toHaveCSS('opacity', '1');
  await expect(panels.nth(1)).toHaveCSS('opacity', '0');
  send();
  await moving(page);
});

test.describe('when something does not arrive', () => {
  for (const [what, pattern] of [['the map', '**/assets/city-*.bin'], ['the drawing code', '**/assets/stage-*.js'], ['the main script', '**/assets/index-*.js']] as const) {
    test(`without ${what} the still page takes over`, async ({ page, problems }) => {
      await page.route(pattern, (route) => route.abort());
      await page.goto('/');
      await still(page);
      await expect(page.getByRole('heading', { name: 'A nakhuda is the master of a vessel.' })).toBeVisible();
      // The browser logs the failed download itself.
      problems.splice(0, problems.length, ...problems.filter((text) => !/Failed to load|NetworkError|CORS|blocked|Cross-Origin/.test(text)));
    });
  }
});

test('a switch that cannot load the motion says so, and works once the connection is back', async ({ page, problems }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/assets/stage-*.js', (route) => route.abort());
  await page.goto('/');
  await page.getByRole('button', { name: 'Play motion' }).click();
  const again = page.getByRole('button', { name: 'Try motion again' });
  await expect(again).toBeEnabled();
  await still(page);
  await page.unroute('**/assets/stage-*.js');
  await again.click();
  await moving(page);
  problems.splice(0, problems.length, ...problems.filter((text) => !/Failed to load|NetworkError|CORS|blocked|Cross-Origin/.test(text)));
});
