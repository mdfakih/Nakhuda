import type { Stroke } from '../gl/fluid';
import type { LettersSource } from '../gl/letters';
import { clamp } from '../gl/math';

/** The liquid ends about this far from a line of text: see "dry" in src/gl/composite.ts. */
const CLEAR_OF_TEXT = 14;

/** Finds the heading's exact place and type, so the canvas can print over it without a jump. */
export function readWordmark(element: HTMLElement): LettersSource | null {
  const pin = element.closest<HTMLElement>('.pin');
  const next = element.parentElement?.querySelector<HTMLElement>('.wordmark-rest');
  const context = document.createElement('canvas').getContext('2d');
  if (!pin || !next || !context) return null;
  const mark = document.createElement('span');
  mark.className = 'baseline-mark';
  element.append(mark);
  const [box, frame, line] = [element.getBoundingClientRect(), pin.getBoundingClientRect(), mark.getBoundingClientRect()];
  mark.remove();
  const style = getComputedStyle(element);
  const font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  context.font = font;
  return {
    text: element.textContent ?? '',
    font,
    spacing: Number.parseFloat(style.letterSpacing) || 0,
    x: box.left - frame.left,
    baseline: line.bottom - frame.top,
    width: box.width,
    capHeight: context.measureText('N').actualBoundingBoxAscent,
    ceiling: Number.parseFloat(getComputedStyle(pin).paddingTop) || 0,
    // Not its box on screen: that moves while the line fades.
    floor: next.offsetTop - CLEAR_OF_TEXT,
  };
}

/** A place on the way across the name, right to left as Urdu is read, in CSS px. `s` runs from 0 to 1. */
export const acrossName = (box: DOMRect, s: number): { readonly x: number; readonly y: number } => ({ x: box.right - s * box.width, y: box.top + box.height * (0.55 + 0.16 * Math.sin(s * 6)) });

/** One moment of a stroke across the name, which shows it in Urdu. */
export function greetingStroke(box: DOMRect, width: number, height: number, s: number): Stroke {
  const at = (t: number): [number, number] => {
    const { x, y } = acrossName(box, t);
    return [x / width, 1 - y / height];
  };
  return { from: at(Math.max(0, s - 0.03)), to: at(s), force: [-90, 20 * Math.cos(s * 6)], dye: 0.5, radius: clamp((box.height * 0.47) / height, 0.075, 0.15) };
}
