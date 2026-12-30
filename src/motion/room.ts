/**
 * Text and drawing share the screen in one of two ways: side by side where it is wide enough, otherwise the drawing
 * above and its text below. CSS lays the text out first. The drawing then gets the room that is left.
 */

/** Side by side. voyage.css asks the same question. */
export const WIDE = '(min-width: 700px) and (min-aspect-ratio: 23/20)';

/** Part of the screen, in CSS pixels from its top left corner. */
export interface Room {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** What needs room. The sheets have two: under the introduction to the stages, and once that has gone. */
export type Subject = 'word' | 'boat' | 'roof' | 'orion' | 'enclave' | 'sheets' | 'sheetsAlone';
export type Rooms = Readonly<Record<Subject, Room>>;

export interface Screen {
  readonly width: number;
  readonly height: number;
  readonly wide: boolean;
  /** 1 on ordinary screens. On large ones the text is larger, and what is drawn keeps pace with it. */
  readonly unit: number;
  readonly rooms: Rooms;
}

/** The text of a scene, and what stands above the drawing (stacked) or below it (side by side). */
export interface Text {
  readonly text: Room;
  readonly note?: Room | undefined;
}

const ORDINARY_TEXT = 16;
/** Side by side, the drawing starts this share of the width after its text and ends before the plumb line. */
const [BESIDE, RIGHT_END] = [0.03, 0.945];
const GAP = 14;
/** With less than this a drawing would be a smudge. It then keeps this much and slips under the text. */
const LEAST = 90;

/** The room that each piece of text leaves on a screen of this size. */
export function roomsFor(texts: Readonly<Record<Subject, Text>>, header: number, width: number, height: number, wide: boolean): Rooms {
  const room = ({ text, note }: Text): Room => {
    if (wide) return { left: text.right + width * BESIDE, top: header, right: width * RIGHT_END, bottom: (note?.top ?? height) - GAP };
    const top = Math.max(header, note?.bottom ?? 0) + GAP / 2;
    return { left: GAP, top, right: width - GAP, bottom: Math.max(top + LEAST, text.top - GAP) };
  };
  const entries = Object.entries(texts).map(([subject, text]) => [subject, room(text)] as const);
  return Object.fromEntries(entries) as Rooms;
}

/** What a screen gets before its text has been measured. */
export function plainScreen(width: number, height: number, wide = width >= 700 && width / height >= 1.15, unit = 1): Screen {
  const text: Room = wide ? { left: 0, top: 0, right: width * 0.39, bottom: height } : { left: 0, top: height * 0.56, right: width, bottom: height };
  const all = { word: { text }, boat: { text }, roof: { text }, orion: { text }, enclave: { text }, sheets: { text }, sheetsAlone: { text } };
  return { width, height, wide, unit, rooms: roomsFor(all, height * 0.09, width, height, wide) };
}

/** Where CSS put an element on its pinned screen. Unlike getBoundingClientRect this ignores the element's present movement. */
function placeOf(element: HTMLElement): Room {
  let [left, top] = [0, 0];
  for (let e: Element | null = element; e instanceof HTMLElement && !e.classList.contains('pin'); e = e.offsetParent) {
    left += e.offsetLeft;
    top += e.offsetTop;
  }
  return { left, top, right: left + element.offsetWidth, bottom: top + element.offsetHeight };
}

/** Reads the text's places from the page. */
export function measureScreen(page: ParentNode, width: number, height: number): Screen {
  const place = (selector: string): Room => {
    const element = page.querySelector<HTMLElement>(selector);
    if (!element) throw new Error(`Missing ${selector}`);
    return placeOf(element);
  };
  const wide = matchMedia(WIDE).matches;
  const card = (scene: string): Text => ({ text: place(`[data-scene="${scene}"] .record-front`), note: place(`[data-scene="${scene}"] .caption`) });
  const stages = (above: string): Text => (wide ? { text: place('.stages-text') } : { text: place('.stage-list'), note: place(above) });
  const texts: Record<Subject, Text> = {
    word: { text: place('.name .panel') },
    boat: { text: place('.hull .panel') },
    roof: { text: place('.hull .panel + .panel') },
    orion: card('orion'),
    enclave: card('enclave'),
    sheets: stages('.stages-head'),
    sheetsAlone: stages('.stages-head h2'),
  };
  const unit = Math.max(1, parseFloat(getComputedStyle(document.documentElement).fontSize) / ORDINARY_TEXT);
  const header = page.querySelector<HTMLElement>('.site-header')?.offsetHeight ?? 0;
  return { width, height, wide, unit, rooms: roomsFor(texts, header, width, height, wide) };
}
