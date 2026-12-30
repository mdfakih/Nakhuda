import { expect, openMoving, test } from './helpers';

test('sends the full set of security headers', async ({ request }) => {
  const headers = (await request.get('/')).headers();
  expect(headers['content-security-policy']).toContain("default-src 'none'");
  expect(headers['content-security-policy']).not.toContain('unsafe');
  expect(headers).toMatchObject({ 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'cross-origin-opener-policy': 'same-origin' });
  expect(headers['strict-transport-security']).toContain('max-age=31536000');
  expect(headers['permissions-policy']).toContain('geolocation=()');
});

test('talks to no other site', async ({ page }) => {
  const hosts = new Set<string>();
  page.on('request', (request) => {
    if (/^https?:/.test(request.url())) hosts.add(new URL(request.url()).host);
  });
  await openMoving(page);
  await page.waitForLoadState('networkidle');
  expect([...hosts]).toEqual(['localhost:4173']);
});

test('blocks injected scripts and markup', async ({ page, problems, browserName }) => {
  await page.goto('/privacy/');
  const result = await page.evaluate(async () => {
    const mark = window as unknown as { hit?: boolean };
    const script = document.createElement('script');
    let inline = 'allowed';
    try {
      script.textContent = 'window.hit = true';
      document.head.append(script);
    } catch {
      inline = 'refused';
    }
    let markup = 'allowed';
    try {
      document.body.insertAdjacentHTML('beforeend', '<img src=x onerror="window.hit = true">');
    } catch {
      markup = 'refused';
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
    return { inline, markup, hit: mark.hit ?? false };
  });
  expect(result.hit).toBe(false);
  if (browserName === 'chromium') expect(result.markup).toBe('refused');
  // The policy reports what it blocked. That is the point of this test.
  problems.length = 0;
});
