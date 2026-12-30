import { expect, test } from './helpers';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

test('asks for what is missing and moves to it', async ({ page }) => {
  await page.goto('/#contact');
  await page.getByRole('button', { name: 'Copy message' }).click();
  const building = page.getByLabel('What do you want to build?');
  await expect(building).toBeFocused();
  await expect(building).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#brief-building-problem')).not.toBeEmpty();
  await building.selectOption('mill');
  await expect(building).not.toHaveAttribute('aria-invalid', 'true');
});

test('writes a message, keeps it on the device and sends nothing', async ({ page, context, browserName }) => {
  if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://localhost:4173' });
  await page.goto('/', { waitUntil: 'networkidle' });
  // Pictures further down the page load as it scrolls. Nothing else may go out, and never with what was typed.
  const requests: string[] = [];
  page.on('request', (request) => {
    if (request.resourceType() !== 'image' || request.method() !== 'GET' || /Kalyan|240|alert/.test(request.url())) requests.push(request.url());
  });
  await page.getByLabel('What do you want to build?').selectOption('home');
  await page.getByLabel('Where is the plot?').fill('Kalyan Road <script>alert(1)</script>');
  await page.getByLabel('Plot area, if you know it').fill('240');
  await page.getByLabel('Anything else').fill('Two floors.\nCar parking.');
  await page.getByRole('button', { name: 'Copy message' }).click();
  await expect(page.locator('#brief-status')).toContainText('Message copied');
  if (browserName === 'chromium') {
    // Reading the clipboard is switched off by the site's own policy, so paste into a field, as a visitor would.
    await page.getByLabel('Anything else').fill('');
    await page.getByLabel('Anything else').press('ControlOrMeta+v');
    const pasted = await page.getByLabel('Anything else').inputValue();
    expect(pasted).toContain('Kalyan Road <script>alert(1)</script>');
    expect(pasted).toContain('240');
  }
  expect(requests).toEqual([]);
  const stored = await page.evaluate(() => ({ cookies: document.cookie, keys: Object.keys(localStorage), session: sessionStorage.length }));
  expect(stored).toEqual({ cookies: '', keys: [], session: 0 });
});
