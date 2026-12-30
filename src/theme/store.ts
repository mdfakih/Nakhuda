import type { Rgb } from './colour';
import { toHex } from './colour';
import { CHART, CHART_PICKS, cssOf, derive, readPicks, samePicks, type Derived, type Palette, type Picks } from './palette';
import { mapRecolour, matrixValues, sheetRecolour, type Affine } from './recolour';

/** public/theme.js reads the same entry before first paint, and only the part called `css`. */
const KEY = 'colours';
const SVG = 'http://www.w3.org/2000/svg';

export interface Theme {
  readonly picks: Picks;
  readonly palette: Palette;
  /** What is not quite as picked, to keep text readable. */
  readonly changed: Derived['changed'];
  /** For the seven sheets on the canvas. */
  readonly sheets: Affine;
}

const ORIGINAL: Theme = { picks: CHART_PICKS, palette: CHART, changed: [], sheets: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0]] };
let theme = ORIGINAL;

/** The canvas asks for this on every frame, so a new theme shows on the next one. */
export const currentTheme = (): Theme => theme;

/** The browser's own bars on a phone go with the page, by day and by night. */
export function paintBars(): void {
  const { land, ink } = theme.palette;
  const colour: Rgb = 'night' in document.documentElement.dataset ? ink : land;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', toHex(colour));
}

function filter(id: string, matrix: Affine): SVGElement {
  const [element, step] = [document.createElementNS(SVG, 'filter'), document.createElementNS(SVG, 'feColorMatrix')];
  element.id = id;
  // In linear light the edges between two inks would come out in a third.
  element.setAttribute('color-interpolation-filters', 'sRGB');
  step.setAttribute('values', matrixValues(matrix));
  element.append(step);
  return element;
}

/** The filters that site.css names, for pictures printed in the original inks. */
function writeFilters(matrices: Readonly<Record<string, Affine>>): void {
  let holder = document.querySelector('#recolour');
  if (!holder) {
    holder = document.createElementNS(SVG, 'svg');
    holder.id = 'recolour';
    holder.setAttribute('aria-hidden', 'true');
    document.body.append(holder);
  }
  holder.replaceChildren(...Object.entries(matrices).map(([id, matrix]) => filter(id, matrix)));
}

function remember(picks: Picks, css: Readonly<Record<string, string>>): void {
  try {
    if (theme === ORIGINAL) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify({ ...picks, css }));
  } catch {
    // Private windows may refuse storage. The colours then last until the page is left.
  }
}

/** Puts the site into these colours and remembers them on this device. */
export function wear(picks: Picks): void {
  const { palette, changed } = derive(picks);
  const root = document.documentElement;
  const css = cssOf(palette);
  if (samePicks(picks, CHART_PICKS)) {
    theme = ORIGINAL;
    for (const name of Object.keys(css)) root.style.removeProperty(name);
    delete root.dataset.themed;
  } else {
    theme = { picks, palette, changed, sheets: sheetRecolour(palette) };
    for (const [name, value] of Object.entries(css)) root.style.setProperty(name, value);
    writeFilters({ 'recolour-map': mapRecolour(palette), 'recolour-sheet': theme.sheets });
    root.dataset.themed = 'ready';
  }
  paintBars();
  remember(picks, css);
}

/** Goes on with the colours of the last visit, mixed anew in case the recipe has changed since. */
export function wearAgain(): void {
  let stored: Picks | null = null;
  try {
    stored = readPicks(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    // Storage is blocked or holds nonsense: start with the original colours.
  }
  // public/theme.js may have put on what is no longer valid. This takes it off again.
  if (stored || 'themed' in document.documentElement.dataset) wear(stored ?? CHART_PICKS);
}

/** Another tab, or the page that the visitor comes back from, may have changed the colours in the meantime. */
export function followOtherPages(onChange: () => void): void {
  const catchUp = (): void => {
    wearAgain();
    onChange();
  };
  addEventListener('storage', ({ key }) => { if (key === KEY || key === null) catchUp(); });
  // The browser may bring a page back just as it was left, without running its scripts again.
  addEventListener('pageshow', ({ persisted }) => { if (persisted) catchUp(); });
}
