import type { Page } from '@playwright/test';
import { expect, goTo, openMoving, test } from './helpers';

/** Slow lines, small budgets, weak devices and old browsers. */

const html = (page: Page) => page.locator('html');
const ready = (page: Page) => expect(html(page)).toHaveAttribute('data-ready', '', { timeout: 20_000 });
const play = (page: Page) => page.getByRole('button', { name: 'Play motion' });

/** Makes the browser give another answer than it would. */
const pretend = (page: Page, object: 'navigator', facts: Readonly<Record<string, unknown>>) =>
  page.addInitScript(([name, values]) => {
    for (const [key, value] of Object.entries(values)) Object.defineProperty(window[name], key, { configurable: true, get: () => value });
  }, [object, facts] as const);

/** The colour of one point of the screen, as red, green and blue. */
async function colourAt(page: Page, x: number, y: number): Promise<number[]> {
  const picture = (await page.screenshot({ clip: { x, y, width: 1, height: 1 } })).toString('base64');
  // Not on the page itself: its policy allows no data addresses.
  const blank = await page.context().newPage();
  const colour = await blank.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const context = document.createElement('canvas').getContext('2d')!;
    context.drawImage(image, 0, 0);
    return [...context.getImageData(0, 0, 1, 1).data.slice(0, 3)];
  }, picture);
  await blank.close();
  return colour;
}

test('while the drawings are on their way the page shows its text on paper, not a black screen', async ({ page }) => {
  let deliver = (): void => {};
  const wait = new Promise<void>((resolve) => { deliver = resolve; });
  await page.route('**/*.bin', async (route) => {
    await wait;
    await route.continue();
  });
  await page.goto('/');
  await expect(html(page)).toHaveAttribute('data-awake', '');
  await page.waitForTimeout(1500);
  const [red = 0, green = 0] = await colourAt(page, 6, 300);
  expect(red).toBeGreaterThan(200);
  expect(green).toBeGreaterThan(180);
  await goTo(page, 'hull', 0.3);
  await expect(page.getByRole('heading', { name: 'Builders took a word from the same root.' })).toBeInViewport({ ratio: 1 });
  deliver();
  await ready(page);
});

test('everything the moving page needs is asked for at once, and only once', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (request) => asked.push(new URL(request.url()).pathname));
  // Held back, the page's own script cannot be what asks for the rest.
  await page.route('**/assets/index-*.js', async (route) => {
    await expect.poll(() => asked.filter((path) => /stage-[\w-]+\.js$|\.bin$/.test(path)).length).toBe(3);
    await route.continue();
  });
  await openMoving(page);
  // The fonts are left out: WebKit loads them twice, but only while a test is holding requests back.
  const once = asked.filter((path) => path.startsWith('/assets/'));
  expect(once.filter((path, i) => once.indexOf(path) !== i)).toEqual([]);
});

test('a lost typeface does not stop the motion', async ({ page, problems }) => {
  await page.route('**/commissioner-display.woff2', (route) => route.abort());
  await openMoving(page);
  await expect(html(page)).toHaveAttribute('data-motion', 'on');
  problems.splice(0);
});

test.describe('while the script is still on its way', () => {
  /** Keeps the page's own script back until the returned function is called. */
  const holdScript = async (page: Page): Promise<() => void> => {
    let deliver = (): void => {};
    const wait = new Promise<void>((resolve) => { deliver = resolve; });
    await page.route('**/assets/index-*.js', async (route) => {
      await wait;
      await route.continue();
    });
    return () => deliver();
  };
  const [upright, sideways] = [{ width: 390, height: 760 }, { width: 760, height: 390 }];
  const start = (page: Page) => page.goto('/', { waitUntil: 'commit' });

  test('a phone turned on its side gets the still page, and motion once it is upright again', async ({ page }) => {
    await page.setViewportSize(upright);
    const deliver = await holdScript(page);
    await start(page);
    await expect(html(page)).toHaveAttribute('data-motion', 'on');
    await page.setViewportSize(sideways);
    deliver();
    await expect(html(page)).toHaveAttribute('data-awake', '');
    await expect(html(page)).toHaveAttribute('data-motion', 'off');
    await page.setViewportSize(upright);
    await ready(page);
  });

  test('a phone turned upright gets motion', async ({ page }) => {
    await page.setViewportSize(sideways);
    const deliver = await holdScript(page);
    await start(page);
    await expect(html(page)).toHaveAttribute('data-motion', 'off');
    await page.setViewportSize(upright);
    deliver();
    await ready(page);
  });

  test('a reader who has waited ten seconds keeps the page as it is then', async ({ page }) => {
    await page.clock.install();
    const deliver = await holdScript(page);
    await start(page);
    await expect(html(page)).toHaveAttribute('data-motion', 'on');
    await page.clock.fastForward(10_500);
    await expect(html(page)).toHaveAttribute('data-motion', 'off');
    deliver();
    await expect(html(page)).toHaveAttribute('data-awake', '');
    await expect(page.locator('#brief')).toBeVisible();
    await expect(play(page)).toBeVisible();
    await expect(html(page)).toHaveAttribute('data-motion', 'off');
  });
});

for (const [name, connection] of [['saves data', { saveData: true, effectiveType: '4g' }], ['is on a very slow line', { saveData: false, effectiveType: '2g' }]] as const) {
  test(`a visitor who ${name} gets the still page, and can ask for the moving one`, async ({ page }) => {
    const asked: string[] = [];
    page.on('request', (request) => asked.push(new URL(request.url()).pathname));
    await pretend(page, 'navigator', { connection });
    await page.goto('/', { waitUntil: 'networkidle' });
    await expect(html(page)).toHaveAttribute('data-motion', 'off');
    expect(asked.filter((path) => /stage-[\w-]+\.js$|\.bin$|worker/.test(path))).toEqual([]);
    await play(page).click();
    await ready(page);
    await page.reload();
    await ready(page);
  });
}

test('a device with little memory gets smaller drawings and no liquid, and is not invited to use it', async ({ page }) => {
  const sheets: string[] = [];
  page.on('request', (request) => sheets.push(...(/stage-\d.*\.(avif|png)$/.exec(request.url()) ?? []).slice(0, 1)));
  await pretend(page, 'navigator', { deviceMemory: 2 });
  await openMoving(page, '/#stages');
  await expect(html(page)).toHaveAttribute('data-liquid', 'off');
  await expect.poll(() => sheets.length).toBeGreaterThan(1);
  expect(sheets.filter((name) => !/-720\.avif$|\.png$/.test(name))).toEqual([]);
  await goTo(page, 'hero', 0);
  await expect(page.getByText('Every line behind the name is a real street in Bhiwandi.')).toBeVisible();
  await expect(page.getByText('Move across the map to see the town at night.')).toBeHidden();
});

test('a device that cannot keep up gets the still page, at the same section, until its owner asks for motion', async ({ page }) => {
  test.slow();
  await page.addInitScript(() => {
    const ask = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (draw) =>
      ask((now) => {
        const until = performance.now() + 90;
        while (performance.now() < until);
        draw(now);
      });
  });
  await openMoving(page);
  await goTo(page, 'orion', 0.7);
  await expect(html(page)).toHaveAttribute('data-motion', 'off', { timeout: 15_000 });
  await expect(page.locator('[data-scene="orion"]')).toBeInViewport();
  // The browser does not have to find out again on the next page.
  await page.reload();
  await expect(html(page)).toHaveAttribute('data-motion', 'off');
  await play(page).click();
  await ready(page);
  await page.waitForTimeout(6000);
  await expect(html(page)).toHaveAttribute('data-motion', 'on');
});

test('a device that takes ages for a frame gets the still page even when nobody touches it', async ({ page }) => {
  test.slow();
  // As seen on a phone without a graphics chip: it takes a few frames on credit, chokes on them, and then answers late and at once by turns.
  await page.addInitScript(() => {
    const [ask, cancel] = [window.requestAnimationFrame.bind(window), window.cancelAnimationFrame.bind(window)];
    let frames = 0;
    window.requestAnimationFrame = (draw) => {
      if ('ready' in document.documentElement.dataset) frames += 1;
      const wait = frames === 5 ? 7500 : frames > 5 && frames % 2 === 0 ? 600 : 0;
      return wait > 0 ? window.setTimeout(() => ask(draw), wait) : ask(draw);
    };
    window.cancelAnimationFrame = (id) => {
      window.clearTimeout(id);
      cancel(id);
    };
  });
  await openMoving(page);
  await expect(html(page)).toHaveAttribute('data-motion', 'off', { timeout: 20_000 });
  await expect(play(page)).toBeVisible();
});

test('the drawing never blinks while it gets fewer pixels, or another size', async ({ page }) => {
  test.slow();
  await page.addInitScript(() => {
    const ask = window.requestAnimationFrame.bind(window);
    const seen = { empty: 0, sizes: new Set<string>() };
    Object.assign(window, { seen });
    window.requestAnimationFrame = (draw) =>
      ask((now) => {
        const until = performance.now() + 40;
        while (performance.now() < until);
        draw(now);
        const canvas = document.querySelector<HTMLCanvasElement>('#chart');
        if (!canvas || !('ready' in document.documentElement.dataset)) return;
        // Whatever is in the canvas at the end of a frame is what the visitor sees. An emptied one is pure black, and no ink here is.
        const gl = canvas.getContext('webgl2')!;
        const pixel = new Uint8Array(4);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.readPixels(canvas.width >> 1, canvas.height >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        seen.sizes.add(`${canvas.width} x ${canvas.height}`);
        if (pixel[0]! + pixel[1]! + pixel[2]! === 0) seen.empty += 1;
      });
  });
  await openMoving(page, '/', { asked: true });
  const sizes = () => page.evaluate(() => (window as unknown as { seen: { sizes: Set<string> } }).seen.sizes.size);
  const { width, height } = page.viewportSize()!;
  await page.mouse.wheel(0, 300);
  await expect.poll(sizes, { timeout: 20_000 }).toBeGreaterThan(1);
  const before = await sizes();
  await page.setViewportSize({ width: width - 40, height: height - 30 });
  await expect.poll(sizes, { timeout: 20_000 }).toBeGreaterThan(before);
  expect(await page.evaluate(() => (window as unknown as { seen: { empty: number } }).seen.empty)).toBe(0);
});

test.describe('in a browser that the script is too new for', () => {
  const expectPlainPage = async (page: Page): Promise<void> => {
    await expect(html(page)).toHaveAttribute('data-motion', 'off');
    await expect(html(page)).not.toHaveClass(/js/);
    // Without a script a menu button would be dead, so the links themselves have to be there.
    await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Contact' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Menu' })).toBeHidden();
    await expect(page.getByRole('button', { name: /motion/ })).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Royal Enclave', exact: true })).toBeVisible();
    await expect(page.getByText('The form writes a message')).toBeHidden();
    await expect(page.getByText('The contact form does not work in this browser.')).toBeVisible();
  };

  test('one that stumbles over new syntax falls back at once', async ({ page, problems }) => {
    await page.route('**/assets/index-*.js', (route) => route.fulfill({ contentType: 'text/javascript', body: 'class { #new syntax };' }));
    await page.goto('/');
    await expectPlainPage(page);
    problems.splice(0);
  });

  test('one without modules never starts', async ({ page }) => {
    await page.addInitScript(() => { delete (HTMLScriptElement.prototype as { noModule?: boolean }).noModule; });
    await page.route('**/assets/index-*.js', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }));
    await page.goto('/');
    await expectPlainPage(page);
  });

  test('one that cannot measure the screen without its bars stays still, with everything else in place', async ({ page }) => {
    await page.addInitScript(() => {
      const supports = CSS.supports.bind(CSS) as (...query: string[]) => boolean;
      CSS.supports = (...query: string[]) => !query.join(' ').includes('svh') && supports(...query);
    });
    await page.goto('/');
    await expect(html(page)).toHaveAttribute('data-motion', 'off');
    await expect(html(page)).toHaveAttribute('data-awake', '');
    await expect(page.getByRole('button', { name: /motion/ })).toBeHidden();
    await expect(page.locator('#brief')).toBeVisible();
    await expect(page.getByText('The contact form does not work in this browser.')).toBeHidden();
  });
});
