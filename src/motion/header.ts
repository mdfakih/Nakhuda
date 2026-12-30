import { archHolds } from '../forms/arch';
import type { Palette } from '../theme/palette';
import { currentTheme, paintBars } from '../theme/store';
import { nightAt, paperAt } from './dusk';
import type { Frame } from './score';

/** Whether text at this height on screen needs its colour for the night. */
export const isDark = (night: number, up: number, inks: Palette = currentTheme().palette): boolean => nightAt(night, up) > inks.nightfall;

const setTone = (element: HTMLElement, tone: 'day' | 'night'): void => {
  if (element.dataset.tone !== tone) element.dataset.tone = tone;
};

/** The page behind the canvas, and the browser's own bars on a phone, go dark with it. */
export function setPageNight(night: boolean): void {
  const root = document.documentElement;
  if ('night' in root.dataset === night) return;
  if (night) root.dataset.night = '';
  else delete root.dataset.night;
  paintBars();
}

/** Keeps the fixed header readable over whatever the canvas shows behind it. */
export class HeaderInk {
  readonly #header: HTMLElement;
  readonly #words: readonly HTMLElement[];
  #places: readonly (readonly [number, number])[] = [];
  #height = 0;
  #ground = '';

  constructor(header: HTMLElement) {
    this.#header = header;
    this.#words = [...header.querySelectorAll<HTMLElement>('.brand, .site-nav a, #menu-toggle, #colours-toggle, #motion-toggle')];
  }

  measure(): void {
    this.#height = this.#header.offsetHeight;
    this.#places = this.#words.map((word) => {
      const box = word.getBoundingClientRect();
      return [box.left + box.width / 2, box.top + box.height / 2];
    });
  }

  /** Back to the plain header of the still page. */
  clear(): void {
    this.#header.removeAttribute('style');
    this.#ground = '';
    for (const element of [this.#header, ...this.#words]) delete element.dataset.tone;
  }

  /** `flowing`: how far, in px, the freely scrolling part of the page has come past the bottom of the screen. */
  update(frame: Pick<Frame, 'night' | 'sea' | 'gate'>, flowing: number, viewport: number): 'day' | 'night' {
    const { night, sea, gate } = frame;
    const tone = isDark(night, 1 - this.#height / 2 / viewport) ? 'night' : 'day';
    setTone(this.#header, tone);
    // The gate opens over the header too. Each word changes ink at the moment the arch passes it.
    this.#words.forEach((word, i) => {
      const place = this.#places[i];
      setTone(word, place && gate.half > 0 && archHolds(gate, place[0], place[1]) ? 'day' : tone);
    });
    // Pinned scenes leave the header clear. Text that scrolls under it needs ground in between.
    const { palette } = currentTheme();
    const ground = flowing > 0 ? `linear-gradient(${paperAt(night, sea, 1, palette)}, ${paperAt(night, sea, 1 - this.#height / viewport, palette)})` : '';
    if (ground !== this.#ground) this.#header.style.backgroundImage = ground;
    this.#ground = ground;
    return tone;
  }
}
