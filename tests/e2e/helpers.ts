import AxeBuilder from '@axe-core/playwright';
import type { AxeResults } from 'axe-core';
import { expect, test as base, type Page } from '@playwright/test';
import type { Picks } from '../../src/theme/palette';

/** Safari upgrades http://localhost to https as the policy asks, and there is no https here. Other browsers leave localhost alone. */
export async function allowPlainLocalhost(page: Page): Promise<void> {
  await page.route(
    () => true,
    async (route) => {
      if (route.request().resourceType() !== 'document') return route.fallback();
      const response = await route.fetch();
      const policy = response.headers()['content-security-policy'] ?? '';
      return route.fulfill({ response, headers: { ...response.headers(), 'content-security-policy': policy.replace('; upgrade-insecure-requests', '') } });
    },
  );
}

/** Every test fails if the page logs an error or its security policy blocks something. */
export const test = base.extend<{ problems: string[] }>({
  problems: [
    async ({ page, browserName }, use) => {
      const problems: string[] = [];
      const webkit = browserName === 'webkit';
      if (webkit) await allowPlainLocalhost(page);
      page.on('console', (message) => {
        // In WebKit, Playwright adds a style sheet of its own to take a screenshot, and the policy refuses it.
        const fromPlaywright = webkit && message.text().startsWith('Refused to apply a stylesheet');
        if (message.type() === 'error' && !fromPlaywright) problems.push(message.text());
      });
      page.on('pageerror', (error) => problems.push(error.message));
      await use(problems);
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

/** `asked`: as someone who has asked for motion before. The page then goes on moving, however busy the computer is that runs the tests. */
export async function openMoving(page: Page, path = '/', { asked = false } = {}): Promise<void> {
  if (asked) await page.addInitScript(() => localStorage.setItem('motion', 'on'));
  await page.goto(path);
  await expect(page.locator('html')).toHaveAttribute('data-ready', '', { timeout: 20_000 });
}

/** As someone who has chosen these colours before. */
export const wearing = (page: Page, picks: Picks): Promise<unknown> =>
  page.addInitScript((colours) => { if (!localStorage.getItem('colours')) localStorage.setItem('colours', JSON.stringify(colours)); }, picks);

/** Scrolls to a share of a scene's run and lets the damped motion arrive. */
export async function goTo(page: Page, scene: string, progress: number): Promise<void> {
  await page.evaluate(
    ([name, p]) => {
      const element = document.querySelector(`[data-scene="${name}"]`)!;
      const box = element.getBoundingClientRect();
      const top = box.top + scrollY;
      scrollTo({ top: element.classList.contains('scene') ? top + p * (box.height - innerHeight) : top - innerHeight * (1 - p), behavior: 'instant' });
    },
    [scene, progress] as const,
  );
  // The page follows the scroll a little behind it. It has arrived when the depth reading stops changing. Colours then fade for 0.45 s.
  await page.waitForFunction(() => {
    const state = window as unknown as { seen?: string; since?: number };
    const depth = document.querySelector('#plumb-depth')?.textContent ?? '';
    if (depth !== state.seen) [state.seen, state.since] = [depth, performance.now()];
    return performance.now() - state.since! > 250;
  });
  await page.waitForTimeout(480);
}

const STANDARDS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

const faults = ({ violations }: AxeResults): string[] =>
  violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 4).join(' | ')}`);

export async function expectAccessible(page: Page): Promise<void> {
  expect(faults(await new AxeBuilder({ page }).withTags(STANDARDS).analyze())).toEqual([]);
}

