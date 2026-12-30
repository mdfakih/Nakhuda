import { expect, expectAccessible, goTo, openMoving, test } from './helpers';

/** The site as it will be once the practice has supplied its facts, built from tests/fixtures/practice-complete.json. */
const SITE = 'http://localhost:4174';
test.use({ contextOptions: { reducedMotion: 'reduce' } });

test('shows every way to reach the practice', async ({ page }) => {
  await page.goto(`${SITE}/`);
  const contact = page.locator('#contact');
  await expect(contact.getByRole('link', { name: '+91 00000 00000' })).toHaveAttribute('href', 'tel:+910000000000');
  await expect(contact.getByRole('link', { name: 'office@example.in' })).toHaveAttribute('href', 'mailto:office@example.in');
  await expect(contact.getByText('1 Example Road, Bhiwandi 000000')).toBeVisible();
  await expect(contact.getByText('Monday to Saturday, 10 am to 6 pm')).toBeVisible();
  await expect(page.locator('footer')).toContainText('Council of Architecture registration CA/2000/00000');
  await expectAccessible(page);
});

test('the card of the practice has no half-empty row', async ({ page }) => {
  await page.goto(`${SITE}/`);
  const gap = await page.locator('.title-block').evaluate((card) => card.getBoundingClientRect().right - card.lastElementChild!.getBoundingClientRect().right);
  expect(gap).toBeLessThan(4);
});

test('hands the message to WhatsApp or email, as the visitor chooses', async ({ page }) => {
  await page.goto(`${SITE}/`);
  await page.evaluate(() => {
    const record = window as unknown as { opened: unknown[] };
    record.opened = [];
    window.open = (...args) => {
      record.opened.push(args);
      return null;
    };
  });
  await page.getByLabel('What do you want to build?').selectOption('mill');
  await page.getByLabel('Where is the plot?').fill('Anjur & Rahnal, survey 12/3');
  await page.getByRole('button', { name: 'Open in WhatsApp' }).click();
  await expect(page.locator('#brief-status')).toContainText('WhatsApp should open');
  const [[address, , features]] = await page.evaluate(() => (window as unknown as { opened: [[string, string, string]] }).opened);
  const link = new URL(address);
  expect(link.origin + link.pathname).toBe('https://wa.me/910000000000');
  expect(link.searchParams.get('text')).toContain('Place: Anjur & Rahnal, survey 12/3');
  expect([...link.searchParams.keys()]).toEqual(['text']);
  expect(features).toContain('noopener');
  await expect(page.getByRole('button', { name: 'Open in email' })).toBeVisible();
});

test('describes the practice to search engines', async ({ page, request }) => {
  await page.goto(`${SITE}/`);
  const data = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!) as Record<string, unknown>;
  expect(JSON.stringify(data)).toContain('CA/2000/00000');
  expect(data).toMatchObject({ '@context': 'https://schema.org', name: 'Nakhuda and Associates', url: 'https://example.in/' });
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://example.in/');
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', 'https://example.in/brand/share.jpg');
  for (const file of ['/robots.txt', '/sitemap.xml', '/.well-known/security.txt', '/brand/share.jpg']) {
    expect((await request.get(SITE + file)).status(), file).toBe(200);
  }
});

test('names the person who answers privacy questions, and warns that WhatsApp sees the message', async ({ page }) => {
  await page.goto(`${SITE}/privacy/`);
  await expect(page.locator('main')).toContainText('Write to A. Person at office@example.in');
  await expect(page.locator('main')).toContainText('the message goes to WhatsApp as it opens');
  await expectAccessible(page);
  await page.goto(`${SITE}/legal/`);
  await expect(page.locator('main')).toContainText('registered under number CA/2000/00000');
});

test.describe('in motion', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } });

  test('has no accessibility faults by day or by night', async ({ page }) => {
    await openMoving(page, `${SITE}/`, { asked: true });
    await expectAccessible(page);
    await goTo(page, 'contact', 1);
    await expectAccessible(page);
  });
});
