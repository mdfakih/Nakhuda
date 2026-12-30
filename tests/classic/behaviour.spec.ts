import { expect, test } from '../e2e/helpers';
import { PAGES } from './pages';

test('pointing at a stage, or reaching it by keyboard, shows its drawing', async ({ page, isMobile }) => {
  test.skip(isMobile, 'A finger cannot point without choosing');
  await page.goto('/');
  const view = page.locator('#stage-view');
  const shown = () => view.locator('img').evaluate((image: HTMLImageElement) => image.currentSrc);
  await view.scrollIntoViewIfNeeded();
  await expect.poll(shown).toContain('/drawings/stage-1-');
  await view.getByRole('link', { name: 'Construction' }).hover();
  await expect.poll(shown).toContain('/drawings/stage-6-');
  await expect(view.locator('img')).toHaveAttribute('alt', /Construction/);
  await expect(view.locator('[data-shown]')).toHaveText(['Construction']);
  await view.getByRole('link', { name: 'Approvals' }).focus();
  await expect.poll(shown).toContain('/drawings/stage-3-');
  await expect.poll(() => view.locator('img').evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
});

test('a stage on the home page leads to its place on the stages page', async ({ page }) => {
  await page.goto('/');
  await page.locator('#stage-view').getByRole('link', { name: 'Construction' }).click();
  await expect(page).toHaveURL(/\/stages\/#construction$/);
  await expect(page.locator('#construction')).toBeInViewport();
});

test('the form asks for what is missing', async ({ page }) => {
  await page.goto('/contact/');
  await page.getByRole('button', { name: 'Copy message' }).click();
  const building = page.getByLabel('What do you want to build?');
  await expect(building).toBeFocused();
  await expect(building).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#brief-building-problem')).not.toBeEmpty();
});

test('the form writes a message, keeps it on the device and sends nothing', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://localhost:4175' });
  await page.goto('/contact/', { waitUntil: 'networkidle' });
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  await page.getByLabel('What do you want to build?').selectOption('home');
  await page.getByLabel('Where is the plot?').fill('Kalyan Road');
  await page.getByRole('button', { name: 'Copy message' }).click();
  await expect(page.locator('#brief-status')).toContainText('Message copied');
  await page.getByLabel('Anything else').press('ControlOrMeta+v');
  await expect(page.getByLabel('Anything else')).toHaveValue(/Kalyan Road/);
  expect(requests).toEqual([]);
  expect(await page.evaluate(() => [document.cookie, localStorage.length, sessionStorage.length])).toEqual(['', 0, 0]);
});

test('every Tab stop comes into view and shows that it has the focus', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Phones have no Tab key');
  for (const path of ['/', '/projects/', '/contact/']) {
    await page.goto(path);
    const seen = new Set<string>();
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press('Tab');
      const stop = await page.evaluate(() => {
        const element = document.activeElement;
        if (!element || element === document.body) return null;
        const box = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        return { name: `${element.tagName} ${element.id || element.textContent?.trim()} ${element.getAttribute('href')}`, seen: box.bottom > 0 && box.top < innerHeight && style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2 };
      });
      if (!stop) break;
      seen.add(stop.name);
      expect.soft(stop.seen, `${path} ${stop.name}`).toBe(true);
    }
    expect(seen.size, path).toBeGreaterThan(12);
  }
});

test.describe('without scripts', () => {
  test.use({ javaScriptEnabled: false });

  test('everything but the form is there, and the page says why', async ({ page }) => {
    await page.goto('/contact/');
    await expect(page.locator('noscript p')).toBeVisible();
    await expect(page.locator('noscript p')).toContainText('The contact form needs scripts');
    await expect(page.locator('#write')).toBeHidden();
    await expect(page.getByRole('main').getByRole('link', { name: 'sample@example.com' })).toBeVisible();
    await page.goto('/');
    await expect(page.getByRole('link', { name: 'Projects' })).toBeVisible();
    await expect(page.locator('#stage-view').getByRole('link')).toHaveCount(7);
  });
});

test('sends the security headers and talks to no other site', async ({ page, request }) => {
  const headers = (await request.get('/')).headers();
  expect(headers['content-security-policy']).toContain("default-src 'none'");
  expect(headers['content-security-policy']).not.toContain('unsafe');
  const hosts = new Set<string>();
  page.on('request', (request) => { if (/^https?:/.test(request.url())) hosts.add(new URL(request.url()).host); });
  for (const path of PAGES) await page.goto(path, { waitUntil: 'networkidle' });
  expect([...hosts]).toEqual(['localhost:4175']);
});
