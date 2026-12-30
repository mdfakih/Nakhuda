import type { Page } from '@playwright/test';

/**
 * Reads the screen the way a person does and lists what is wrong with it: text cut off, text on text, text under the
 * header, and drawings with no room left. An empty list means the scene fits.
 */
export const misfits = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const problems = new Set<string>();
    const [width, height] = [document.documentElement.clientWidth, innerHeight];
    const wide = document.documentElement.scrollWidth - width;
    if (wide > 1) problems.add(`the page is ${wide}px wider than the screen`);
    const header = document.querySelector('.site-header')!.getBoundingClientRect();
    const near = (a: number, b: number): boolean => Math.abs(a - b) < 2;

    interface Line {
      readonly text: string;
      readonly element: Element;
      readonly box: DOMRect;
      readonly card: Element | null;
    }
    const showing = (element: Element): boolean => {
      let opacity = 1;
      for (let e: Element | null = element; e && e !== document.body; e = e.parentElement) {
        const style = getComputedStyle(e);
        opacity *= Number(style.opacity);
        if (style.visibility === 'hidden' || style.display === 'none' || /^inset\((50%|0px 0px 100%)/.test(style.clipPath)) return false;
      }
      return opacity > 0.6;
    };
    // A scene that is sliding in or out is not meant to be read yet. Its text counts while its screen stands still.
    const settled = (element: Element): boolean => {
      const pin = element.closest('.pin');
      return !pin || near(pin.getBoundingClientRect().top, 0);
    };
    const facing = (element: Element): boolean => {
      const face = element.closest<HTMLElement>('.record-face');
      if (face?.inert) return false;
      const drum = element.closest<HTMLElement>('.ring-cards li');
      return !drum || Number(drum.style.getPropertyValue('--shade') || 0) < 0.05;
    };

    const painted = (element: Element): boolean => !/^rgba\(.*, 0(\.[0-4]\d*)?\)$/.test(getComputedStyle(element).backgroundColor);
    /** What is painted over the middle of a line of text, if anything is. */
    const cover = (box: DOMRect, element: Element): Element | undefined => {
      const stack = document.elementsFromPoint(box.x + box.width / 2, box.y + box.height / 2);
      const own = stack.findIndex((e) => e.contains(element) || element.contains(e));
      return stack.slice(0, Math.max(0, own)).find((e) => painted(e) && showing(e));
    };

    /** A line's box is taller than its letters: from the top of a capital to where most letters end. */
    const letters = ({ top, bottom, height: size }: DOMRect): readonly [number, number] => [top + size * 0.2, bottom - size * 0.2];

    const lines: Line[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const element = node.parentElement!;
      const text = node.textContent!.trim().slice(0, 30);
      if (!text || element.closest('.visually-hidden, .plumb-hit, noscript, script, option') || !settled(element) || !facing(element) || !showing(element)) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const box of range.getClientRects()) {
        if (box.bottom < 0 || box.top > height + 400) continue;
        const over = cover(box, element);
        // A card that has been turned over may cover the note above it: its reader has asked for the card.
        // On the still page the header has ground of its own, and the text passes under it.
        if (box.width <= 2 || over?.closest('.record-back, .site-header')) continue;
        if (over) problems.add(`"${text}" is behind ${over.className || over.localName}`);
        lines.push({ text, element, box, card: element.closest('.record-face, .ring-cards li') });
      }
    }

    for (const { text, element, box, card } of lines) {
      if (box.left < -1 || box.right > width + 1) problems.add(`"${text}" runs off the side`);
      const pinned = element.closest('.pin') !== null;
      const [top, bottom] = letters(box);
      if (pinned && bottom > height) problems.add(`"${text}" is cut off at the bottom`);
      if (pinned && top < header.bottom - 6) problems.add(`"${text}" is under the header`);
      if (card) {
        const edge = card.getBoundingClientRect();
        if (box.bottom > edge.bottom + 1 || box.right > edge.right + 1) problems.add(`"${text}" does not fit its card`);
      }
    }
    lines.forEach((a, i) => {
      for (const b of lines.slice(i + 1)) {
        if (a.element.contains(b.element) || b.element.contains(a.element)) continue;
        const across = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left);
        const [[top, bottom], [otherTop, otherBottom]] = [letters(a.box), letters(b.box)];
        if (across > 3 && Math.min(bottom, otherBottom) - Math.max(top, otherTop) > 2) problems.add(`"${a.text}" and "${b.text}" are on top of each other`);
      }
    });
    return [...problems];
  });

/** Height in CSS pixels that the text of a scene leaves for its drawing on a screen where the two are stacked. */
export const roomForDrawing = (page: Page, scene: string): Promise<number> =>
  page.evaluate((name) => {
    const section = document.querySelector(`[data-scene="${name}"]`)!;
    const above = [document.querySelector('.site-header'), section.querySelector('.caption'), section.querySelector('.stages-head'), section.querySelector('.conditions-head')];
    const below = [...section.querySelectorAll('.panel, .record-front, .stage-list')];
    const top = Math.max(...above.map((e) => e?.getBoundingClientRect().bottom ?? 0));
    const bottom = Math.min(...below.filter((e) => Number(getComputedStyle(e).opacity) > 0.6).map((e) => e.getBoundingClientRect().top));
    return Math.round(bottom - top);
  }, scene);
