import type { Page } from '@playwright/test';
import { contrast, parseHex } from '../../src/theme/colour';
import { PRESETS } from '../../src/theme/presets';
import { allowPlainLocalhost, expect, expectAccessible, goTo, openMoving, test, wearing } from './helpers';

/** The "Colours" button in the header: ready-made themes, and a picker for each colour. */

/** Milliseconds after which words in the header have changed colour. */
const FADE = 300;

const html = (page: Page) => page.locator('html');
const button = (page: Page) => page.getByRole('button', { name: 'Colours', exact: true });
const panel = (page: Page) => page.getByRole('dialog', { name: 'Colours of this site' });
const land = (page: Page) => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--land').trim());
const preset = (name: string) => PRESETS.find((p) => p.name === name)!.picks;
const still = (page: Page) => page.emulateMedia({ reducedMotion: 'reduce' });

/** What the canvas has printed in one spot of open ground, as red, green and blue. */
async function paperOnCanvas(page: Page): Promise<number[]> {
  const { width, height } = page.viewportSize()!;
  return page.evaluate(([x, y]) => new Promise<number[]>((resolve) => {
    requestAnimationFrame(() => {
      const canvas = document.querySelector<HTMLCanvasElement>('#chart')!;
      const gl = canvas.getContext('webgl2')!;
      const pixel = new Uint8Array(4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.readPixels(Math.round(x! * canvas.width), Math.round(y! * canvas.height), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      resolve([...pixel.slice(0, 3)]);
    });
  }), [8 / width, 1 - 100 / height]);
}
const expectClose = (seen: readonly number[], hex: string): void => {
  const wanted = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
  expect(Math.max(...seen.map((v, i) => Math.abs(v - wanted[i]!))), `${seen} is not ${hex}`).toBeLessThan(8);
};

test('a ready-made theme colours the page and the drawing, and stays on every page until the original is chosen', async ({ page }) => {
  await openMoving(page, '/', { asked: true });
  await goTo(page, 'hull', 0.3);
  expectClose(await paperOnCanvas(page), '#8cc6d6');
  await button(page).click();
  await panel(page).getByRole('radio', { name: 'Terracotta' }).check();
  await expect.poll(() => land(page)).toBe(preset('Terracotta').land);
  expectClose(await paperOnCanvas(page), preset('Terracotta').water);
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', preset('Terracotta').land);

  await page.goto('/privacy/');
  expect(await land(page)).toBe(preset('Terracotta').land);
  await expect(page.locator('.site-header')).toHaveCSS('background-color', 'rgb(236, 176, 140)');
  await button(page).click();
  await expect(panel(page).getByRole('radio', { name: 'Terracotta' })).toBeChecked();
  await panel(page).getByRole('radio', { name: 'Original' }).check();
  await expect(html(page)).not.toHaveAttribute('style', /./);
  await expect(html(page)).not.toHaveAttribute('data-themed');
  expect(await page.evaluate(() => localStorage.getItem('colours'))).toBeNull();
  expect(await land(page)).toBe('#f0d788');
});

test('each colour can be picked by itself, and text stays readable', async ({ page }) => {
  await still(page);
  await page.goto('/');
  await button(page).click();
  await panel(page).getByLabel('Background').fill('#14213d');
  await expect.poll(() => land(page)).toBe('#14213d');
  // Dark text would be lost on this ground, and the light text that takes its place would be lost on light water.
  await expect.poll(() => page.locator('.brand').evaluate((e) => Math.min(...getComputedStyle(e).color.match(/\d+/g)!.map(Number)))).toBeGreaterThan(180);
  await expect(panel(page).getByRole('status')).toContainText('so that you can read it: water, text on the background');
  await expect(panel(page).getByText('#14213d')).toBeVisible();
  await expect(panel(page).locator('input[type="radio"]:checked')).toHaveCount(0);
  await page.waitForTimeout(FADE);
  await expectAccessible(page);
  await page.reload();
  expect(await land(page)).toBe('#14213d');
  await expect(html(page)).toHaveAttribute('data-themed', 'ready');
  await button(page).click();
  await expect(panel(page).getByRole('status')).toContainText('so that you can read it: water, text on the background');
});

test('colours chosen in another tab, or on the page one comes back from, arrive here too', async ({ page, browserName }) => {
  await still(page);
  await page.goto('/');
  await button(page).click();
  const other = await page.context().newPage();
  if (browserName === 'webkit') await allowPlainLocalhost(other);
  await still(other);
  await other.goto('/legal/');
  await button(other).click();
  await panel(other).getByRole('radio', { name: 'Indigo' }).check();
  await expect.poll(() => land(page)).toBe(preset('Indigo').land);
  await expect(panel(page).getByRole('radio', { name: 'Indigo' })).toBeChecked();
  await other.close();
  await page.getByRole('contentinfo').getByRole('link', { name: 'Privacy' }).click();
  await expect(page).toHaveURL(/privacy/);
  await button(page).click();
  await panel(page).getByRole('radio', { name: 'Marble' }).check();
  await page.goBack();
  await expect.poll(() => land(page)).toBe(preset('Marble').land);
});

test('Escape closes the panel after a click on its own paper, and the back of a card shows its focus in a dark theme', async ({ page }) => {
  await still(page);
  await wearing(page, preset('Lamplight'));
  await page.goto('/');
  await button(page).click();
  await panel(page).getByText('Choose a theme').click();
  await page.keyboard.press('Escape');
  await expect(panel(page)).toBeHidden();
  const [accent, leaf] = await page.locator('.record-back').first().evaluate((e) => ['--accent', '--leaf'].map((name) => getComputedStyle(e).getPropertyValue(name).trim()));
  expect(contrast(parseHex(accent!), parseHex(leaf!))).toBeGreaterThanOrEqual(3);
});

test('chosen colours are there before the script is, and the town does not show in the old ones', async ({ page }) => {
  await still(page);
  await wearing(page, preset('Blueprint'));
  await page.goto('/');
  await expect(html(page)).toHaveAttribute('data-themed', 'ready');
  let deliver = (): void => {};
  const wait = new Promise<void>((resolve) => { deliver = resolve; });
  await page.route('**/assets/*.js', async (route) => {
    await wait;
    await route.continue();
  });
  await page.reload({ waitUntil: 'commit' });
  await expect(page.locator('.site-header')).toHaveCSS('background-color', 'rgb(19, 64, 116)');
  const town = () => page.locator('.hero').evaluate((e) => getComputedStyle(e, '::before').visibility);
  expect(await town()).toBe('hidden');
  deliver();
  await expect.poll(town).toBe('visible');
});

for (const [what, stored] of [['nonsense', '{{'], ['another shape', '{"css":{"--land":"url(//example.com)","color":"red"}}'], ['a list', '[1,2]']] as const) {
  test(`${what} in storage leaves the original colours`, async ({ page }) => {
    await still(page);
    await page.addInitScript((value) => localStorage.setItem('colours', value), stored);
    await page.goto('/');
    await expect(html(page)).toHaveAttribute('data-awake', '');
    expect(await land(page)).toBe('#f0d788');
    await expect(html(page)).not.toHaveAttribute('data-themed');
  });
}

test('the panel closes with Escape, with a click beside it and when the menu opens', async ({ page, isMobile }) => {
  await still(page);
  await page.goto('/');
  await button(page).focus();
  await page.keyboard.press('Enter');
  await expect(panel(page).getByRole('radio', { name: 'Original' })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(panel(page).getByRole('radio', { name: 'Monsoon' })).toBeChecked();
  expect(await land(page)).toBe(preset('Monsoon').land);
  await page.keyboard.press('Escape');
  await expect(panel(page)).toBeHidden();
  await expect(button(page)).toBeFocused();
  await expect(button(page)).toHaveAttribute('aria-expanded', 'false');

  await button(page).click();
  await expect(panel(page)).toBeVisible();
  await page.mouse.click(4, page.viewportSize()!.height - 4);
  await expect(panel(page)).toBeHidden();

  if (!isMobile) return;
  const menu = page.locator('#menu-toggle');
  await menu.click();
  await button(page).click();
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await expect(panel(page)).toBeVisible();
  await menu.click();
  await expect(panel(page)).toBeHidden();
});

test('the panel has no accessibility faults on the home page and on a reading page', async ({ page }) => {
  await still(page);
  for (const path of ['/', '/legal/']) {
    for (const name of ['Marble', 'Lamplight']) {
      await page.goto(path);
      await button(page).click();
      await panel(page).getByRole('radio', { name }).check();
      await page.waitForTimeout(FADE);
      await expectAccessible(page);
    }
  }
});

const WINDOWS = [
  [240, 294], [280, 620], [320, 454], [344, 750], [360, 512], [390, 664], [430, 780], [521, 800], [600, 900], [740, 320],
  [768, 954], [861, 900], [884, 1000], [960, 490], [1024, 500], [1180, 720], [1181, 720], [1440, 810], [2560, 1300],
] as const;

/** Lists what is wrong with the header: things off the side, on top of each other, or squeezed until their sign is gone. */
const headerFaults = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const items = [...document.querySelectorAll<HTMLElement>('.brand-mark, .brand-name, .site-nav a, .site-header button')].filter((e) => e.checkVisibility({ visibilityProperty: true }));
    const boxes = items.map((element) => ({ element, name: element.id || element.textContent!.trim() || 'mark', box: element.getBoundingClientRect() }));
    const share = (from: number, to: number, otherFrom: number, otherTo: number): number => Math.min(to, otherTo) - Math.max(from, otherFrom);
    return boxes.flatMap(({ element, name, box }, i) => [
      ...(box.left < 0 || box.right > document.documentElement.clientWidth ? [`${name} runs off the side`] : []),
      ...(element.localName === 'button' && element.scrollWidth > element.clientWidth ? [`${name} is too narrow for what is in it`] : []),
      ...[...element.querySelectorAll('svg')].filter((sign) => sign.getBoundingClientRect().width < 16).map(() => `${name} has lost its sign`),
      ...(name === 'mark' && box.width < 24 ? ['the mark is squeezed'] : []),
      ...boxes.slice(i + 1).filter((b) => share(box.left, box.right, b.box.left, b.box.right) > 0.5 && share(box.top, box.bottom, b.box.top, b.box.bottom) > 0.5).map((b) => `${name} touches ${b.name}`),
    ]);
  });

for (const path of ['/', '/privacy/']) {
  test(`the header of ${path} and the panel fit every window, from a folded phone to a wide screen`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'The sizes are set here, so one Chrome is enough');
    await still(page);
    await page.goto(path);
    for (const [width, height] of WINDOWS) {
      await page.setViewportSize({ width, height });
      // The motion button goes away in windows that are too small for motion, a moment after they change.
      await expect.configure({ soft: true }).poll(() => headerFaults(page), { message: `${width} x ${height}`, timeout: 2000 }).toEqual([]);
      expect.soft((await page.locator('.brand-name').boundingBox())!.height, `lines of the name at ${width}`).toBeLessThan(45);
      await expect.soft(button(page), `${width}`).toBeInViewport({ ratio: 1 });
      await button(page).click();
      const box = (await panel(page).boundingBox())!;
      expect.soft(box.x >= 0 && box.x + box.width <= width && box.y + box.height <= height, `the panel fits ${width} x ${height}`).toBe(true);
      const cut = await panel(page).evaluate((e) => [e, ...e.querySelectorAll('label, label span')].filter((part) => part.scrollWidth > part.clientWidth + 1 && getComputedStyle(part).display !== 'inline').map((part) => part.textContent));
      expect.soft(cut, `the panel at ${width}`).toEqual([]);
      await button(page).click();
    }
  });
}
