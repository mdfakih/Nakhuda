import { expect, expectAccessible, test } from '../e2e/helpers';
import { misfits } from '../e2e/fit';
import { PAGES } from './pages';

for (const path of PAGES) {
  test(`${path} is complete, honest about its samples and free of accessibility faults`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page).toHaveTitle(/Nakhuda and Associates/);
    await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute('content', 'noindex');
    await expect(page.locator('.footer-notice')).toContainText('These details are samples: registration number, phone');
    await expectAccessible(page);
  });
}

test('every link inside the site leads somewhere', async ({ page, request }) => {
  const links = new Set<string>();
  for (const path of PAGES) {
    await page.goto(path);
    for (const href of await page.locator('a[href]').evaluateAll((all) => all.map((a) => (a as HTMLAnchorElement).href))) if (href.startsWith('http://localhost')) links.add(href);
  }
  expect(links.size).toBeGreaterThan(20);
  for (const link of links) {
    const { hash } = new URL(link);
    const response = await request.get(link);
    expect(response.status(), link).toBe(200);
    if (hash) expect(await response.text(), link).toContain(`id="${hash.slice(1)}"`);
  }
});

test('the menu names the page a visitor is on', async ({ page }) => {
  const current = page.locator('.site-nav [aria-current]');
  await page.goto('/practice/');
  await expect(current).toHaveText('Practice');
  await expect(current).toHaveAttribute('aria-current', 'page');
  await page.goto('/projects/royal-enclave/');
  await expect(current).toHaveText('Projects');
  await expect(current).toHaveAttribute('aria-current', 'true');
  await page.goto('/');
  await expect(current).toHaveCount(0);
});

test.describe('fits every screen', () => {
  test.skip(({ isMobile }) => isMobile, 'The sizes are set here, so one Chrome is enough');

  for (const width of [240, 280, 320, 375, 430, 701, 768, 1024, 1366, 1920, 2560, 3840]) {
    test(`all pages at ${width} px`, async ({ page }) => {
      test.slow();
      // Tall, so that a page is read in one or two looks. The cover has a test of its own.
      await page.setViewportSize({ width, height: 3000 });
      for (const path of PAGES.slice(1)) {
        await page.goto(path);
        const height = await page.evaluate(() => document.documentElement.scrollHeight);
        for (let y = 0; y < height; y += 3000) {
          await page.evaluate((top) => scrollTo(0, top), y);
          expect.soft(await misfits(page), `${path} from ${y}`).toEqual([]);
        }
      }
    });
  }

  for (const [width, height] of [[320, 454], [360, 512], [375, 553], [390, 664], [430, 780], [740, 320], [768, 954], [1024, 500], [1280, 585], [1366, 625], [1440, 810], [1920, 950], [2560, 1300], [3440, 1300], [3840, 1900]] as const) {
    test(`the cover at ${width} x ${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto('/');
      expect(await misfits(page)).toEqual([]);
      const { street, lead, name } = await page.evaluate(() => {
        const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
        return { street: box('.cover img').toJSON() as DOMRect, lead: box('.cover p').toJSON() as DOMRect, name: box('.cover h1').toJSON() as DOMRect };
      });
      expect(name.top).toBeGreaterThan(40);
      expect(street.top).toBeGreaterThanOrEqual(lead.bottom - 1);
      expect(street.width).toBeCloseTo(width, 0);
      // The whole street is in the first view, on every screen that has the height for it.
      if (height >= 580) expect(street.bottom).toBeLessThanOrEqual(height);
    });
  }
});
