import { expect, expectAccessible, test } from './helpers';

const HEADINGS = ['Nakhuda and Associates', 'A nakhuda is the master of a vessel.', 'Builders took a word from the same root.', 'Work on the public register', 'Suncity Orion', 'Royal Enclave', 'Seven stages, first sketch to finished building', 'What Bhiwandi asks of a building', 'The practice', 'Start with the plot'];

test.describe('for visitors who ask for less motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('the page is an ordinary document with everything on it', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'off');
    for (const name of HEADINGS) await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
    await expect(page.getByText('P51700008247')).toBeVisible();
    await expect(page.getByText('P51700049780')).toBeVisible();
    await expectAccessible(page);
  });

  test('downloads neither the drawing code nor the map data', async ({ page }) => {
    const asked: string[] = [];
    page.on('request', (request) => asked.push(new URL(request.url()).pathname));
    await page.goto('/', { waitUntil: 'networkidle' });
    expect(asked.filter((path) => /stage-[\w-]+\.js|worker|\.bin$/.test(path))).toEqual([]);
  });

  for (const width of [320, 640, 1024, 1920]) {
    test(`fits ${width} px without scrolling sideways`, async ({ page }) => {
      await page.setViewportSize({ width, height: 700 });
      await page.goto('/');
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    });
  }
});

test('nothing is hidden by the notch of a phone held sideways', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Only Chrome can pretend to have a notch.');
  const notch = 47;
  await page.setViewportSize({ width: 844, height: 390 });
  await (await page.context().newCDPSession(page)).send('Emulation.setSafeAreaInsetsOverride', { insets: { left: notch, right: notch } });
  await page.goto('/');
  const edges = await page.evaluate(() =>
    [...document.querySelectorAll('.brand, #menu-toggle, main :is(h2, h3, h4, p, dl, img, input), .site-footer :is(p, a)')]
      .filter((element) => element.checkVisibility())
      .map((element) => element.getBoundingClientRect())
      .filter((box) => box.width > 1)
      .map(({ left, right }) => Math.min(left, innerWidth - right)));
  expect(edges.length).toBeGreaterThan(60);
  expect(Math.min(...edges)).toBeGreaterThanOrEqual(notch);
});

test('the map is credited beside it, and everything borrowed on the legal page, but nothing in the footer', async ({ page }) => {
  for (const path of ['/', '/privacy/', '/accessibility/']) {
    await page.goto(path);
    expect(await page.getByRole('contentinfo').textContent(), path).not.toMatch(/OpenStreetMap|city-roads|Open Font License/);
  }
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'OpenStreetMap contributors' })).toHaveCount(1);
  await expect(page.locator('.hero').getByRole('link', { name: 'OpenStreetMap contributors' })).toBeInViewport();
  // The licences ask for these, so each page has to lead there.
  await page.getByRole('contentinfo').getByRole('link', { name: 'Legal' }).click();
  for (const name of ['OpenStreetMap contributors', 'Open Database License', 'city-roads', 'SIL Open Font License 1.1']) await expect(page.getByRole('link', { name })).toBeVisible();
});

test('a tapped button does not stay highlighted', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'A finger leaves no pointer behind that could move away');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const menu = page.locator('#menu-toggle');
  await menu.tap();
  await expect(menu).toHaveAttribute('aria-expanded', 'true');
  await menu.tap();
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await expect(menu).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('everything can be read and every link works', async ({ page }) => {
    await page.goto('/');
    for (const name of HEADINGS) await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
    await expect(page.locator('#brief')).toBeHidden();
    await expect(page.getByText('The form writes a message')).toBeHidden();
    await expect(page.getByText('The contact form does not work in this browser.')).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Contact' })).toBeVisible();
    await expect(page.getByRole('button', { name: /motion/ })).toBeHidden();
  });
});

for (const [path, heading] of [['/privacy/', 'Privacy'], ['/legal/', 'Legal'], ['/accessibility/', 'Accessibility']] as const) {
  test(`${path} is accessible and leads home`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    await expectAccessible(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    await page.getByRole('link', { name: 'Nakhuda and Associates' }).first().click();
    await expect(page).toHaveURL(/\/$/);
  });
}

test('an unknown address says so and leads home', async ({ page, problems }) => {
  const response = await page.goto('/no-such-page');
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('link', { name: 'Go to the home page' })).toBeVisible();
  await expectAccessible(page);
  // The browser itself logs the 404 of the page asked for.
  problems.splice(0, problems.length, ...problems.filter((text) => !text.includes('404')));
});
