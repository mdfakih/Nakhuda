import { expect, openMoving, test } from './helpers';

test('scrolls without dropped frames', async ({ page }) => {
  await openMoving(page);
  await page.waitForTimeout(1200);
  const late = await page.evaluate(async () => {
    const gaps: number[] = [];
    const from = document.querySelector('[data-scene="hull"]')!.getBoundingClientRect().top + scrollY;
    await new Promise<void>((resolve) => {
      let last = 0;
      let y = from;
      const step = (now: number): void => {
        if (last) gaps.push(now - last);
        last = now;
        y += 24;
        scrollTo({ top: y, behavior: 'instant' });
        if (gaps.length < 420) requestAnimationFrame(step);
        else resolve();
      };
      requestAnimationFrame(step);
    });
    return gaps.filter((gap) => gap > 34).length / gaps.length;
  });
  expect(late).toBeLessThan(0.02);
});
