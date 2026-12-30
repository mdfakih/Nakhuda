/** Colours as three numbers from 0 to 255, and the arithmetic that themes are made with. */
export type Rgb = readonly [red: number, green: number, blue: number];
/** Hue, saturation and lightness, each from 0 to 1. */
type Hsl = readonly [hue: number, saturation: number, lightness: number];

export const WHITE: Rgb = [255, 255, 255];
export const BLACK: Rgb = [0, 0, 0];

const HEX = /^#[0-9a-f]{6}$/i;
/** Lightness changes by this much at a time until a colour passes. */
const STEP = 0.01;

export const isHex = (value: unknown): value is string => typeof value === 'string' && HEX.test(value);

export function parseHex(hex: string): Rgb {
  if (!isHex(hex)) throw new RangeError(`"${hex}" is not a colour such as #0b2a33`);
  return [Number.parseInt(hex.slice(1, 3), 16), Number.parseInt(hex.slice(3, 5), 16), Number.parseInt(hex.slice(5, 7), 16)];
}

const byte = (value: number): string => Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, '0');

export const toHex = (colour: Rgb, alpha = 1): string => `#${colour.map(byte).join('')}${alpha < 1 ? byte(alpha * 255) : ''}`;

export const blend = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

const linear = (value: number): number => (value / 255 <= 0.04045 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4);
/** WCAG 2 relative luminance, from 0 to 1. */
export const luminance = ([r, g, b]: Rgb): number => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);

/** WCAG 2 contrast ratio of two luminances, from 1 to 21. */
export const ratio = (a: number, b: number): number => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
export const contrast = (a: Rgb, b: Rgb): number => ratio(luminance(a), luminance(b));

export function toHsl([red, green, blue]: Rgb): Hsl {
  const [r, g, b] = [red / 255, green / 255, blue / 255];
  const [most, least] = [Math.max(r, g, b), Math.min(r, g, b)];
  const [range, lightness] = [most - least, (most + least) / 2];
  if (range === 0) return [0, 0, lightness];
  const turn = most === r ? (g - b) / range + 6 : most === g ? (b - r) / range + 2 : (r - g) / range + 4;
  return [(turn % 6) / 6, range / (1 - Math.abs(2 * lightness - 1)), lightness];
}

export function fromHsl([hue, saturation, lightness]: Hsl): Rgb {
  const reach = saturation * Math.min(lightness, 1 - lightness);
  const channel = (offset: number): number => {
    const k = (offset + hue * 12) % 12;
    return 255 * (lightness - reach * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  };
  return [channel(0), channel(8), channel(4)];
}

/** The colour itself if it passes, or else the nearest one of the same hue that does. White or black if none does. */
export function shade(colour: Rgb, way: 'lighter' | 'darker', passes: (colour: Rgb) => boolean): Rgb {
  if (passes(colour)) return colour;
  const [hue, saturation, start] = toHsl(colour);
  const by = way === 'lighter' ? STEP : -STEP;
  for (let lightness = start + by; lightness > 0 && lightness < 1; lightness += by) {
    // What the screen shows is rounded, so that is what has to pass.
    const candidate = parseHex(toHex(fromHsl([hue, saturation, lightness])));
    if (passes(candidate)) return candidate;
  }
  return way === 'lighter' ? WHITE : BLACK;
}
