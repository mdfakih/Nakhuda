import { expect, openMoving, test } from './helpers';

test('every Tab stop on the moving page comes into view and shows that it has the focus', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'Safari leaves links and buttons out of the Tab order unless its user turns that on');
  await openMoving(page);
  const seen: string[] = [];
  const faults: string[] = [];
  for (let i = 0; i < 80; i++) {
    await page.keyboard.press('Tab');
    await page.waitForTimeout(170);
    const stop = await page.evaluate(() => {
      const element = document.activeElement as HTMLElement | null;
      if (!element || element === document.body) return null;
      const box = element.getBoundingClientRect();
      let opacity = 1;
      for (let e: HTMLElement | null = element; e; e = e.parentElement) opacity *= Number(getComputedStyle(e).opacity);
      const style = getComputedStyle(element);
      const name = `${element.tagName.toLowerCase()} ${(element.getAttribute('aria-label') ?? element.textContent ?? '').trim().slice(0, 40) || element.id}`;
      return {
        name,
        inView: box.bottom > 0 && box.top < innerHeight && box.right > 0 && box.left < innerWidth,
        opacity,
        outlined: style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2,
      };
    });
    if (!stop) break;
    seen.push(stop.name);
    if (!stop.inView || stop.opacity < 0.9 || !stop.outlined) faults.push(`${stop.name}: ${JSON.stringify({ ...stop, name: undefined })}`);
  }
  expect(faults).toEqual([]);
  expect(seen.join('\n')).toMatch(/Turn over for the register entry[^]*MahaRERA website[^]*Next condition[^]*brief-place[^]*Copy message[^]*Accessibility/);
});
