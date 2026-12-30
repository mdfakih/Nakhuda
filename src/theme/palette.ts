import { smoothstep } from '../gl/math';
import { BLACK, WHITE, blend, contrast, fromHsl, isHex, luminance, parseHex, ratio, shade, toHex, toHsl, type Rgb } from './colour';

/** The four colours that a visitor chooses, as hex. Everything else is mixed from them. */
export interface Picks {
  readonly land: string;
  readonly water: string;
  /** Text, lines and the night. */
  readonly ink: string;
  readonly mark: string;
}

/** Every colour of the site. The style sheets get them from `cssOf`, the canvas reads them here. */
export interface Palette {
  readonly land: Rgb;
  readonly water: Rgb;
  readonly waterLight: Rgb;
  readonly ink: Rgb;
  readonly inkDeep: Rgb;
  /** Water at night. */
  readonly inkSoft: Rgb;
  /** What the canvas shows on average at night, where the ground shades from `ink` to `inkDeep`. */
  readonly nightPaper: Rgb;
  /** Text and lines on land and water by day. Light where the land is dark. */
  readonly dayText: Rgb;
  readonly daySoft: Rgb;
  /** As faint as text may be. */
  readonly dayFaint: Rgb;
  readonly dayMark: Rgb;
  /** Share of the accent in the paper at dusk. */
  readonly dusk: number;
  /** How dark the paper is, from 0 to 1, when text changes from its colour by day to the one by night. */
  readonly nightfall: number;
  readonly nightText: Rgb;
  readonly nightSoft: Rgb;
  readonly nightLine: Rgb;
  readonly nightMark: Rgb;
  /** The accent in lines and shapes at night, stronger than it may be in text. */
  readonly nightGlow: Rgb;
  readonly lamp: Rgb;
  /** The accent on white paper. */
  readonly mark: Rgb;
  readonly paperSoft: Rgb;
  /** The land's colour on cards and buttons: always light, because their text is ink. */
  readonly leaf: Rgb;
  /** The accent on a leaf. */
  readonly leafMark: Rgb;
}

export const CHART_PICKS: Picks = { land: '#f0d788', water: '#8cc6d6', ink: '#0b2a33', mark: '#b5135f' };

/** The original colours, chosen by eye. The style sheet src/styles/tokens.css names the same ones. */
export const CHART: Palette = {
  land: [240, 215, 136],
  water: [140, 198, 214],
  waterLight: [207, 230, 236],
  ink: [11, 42, 51],
  inkDeep: [7, 30, 38],
  inkSoft: [21, 69, 82],
  nightPaper: [9, 36, 45],
  dayText: [11, 42, 51],
  daySoft: [36, 68, 77],
  dayFaint: [54, 72, 67],
  dayMark: [181, 19, 95],
  dusk: 0.5,
  nightfall: 0.46,
  nightText: [246, 231, 180],
  nightSoft: [217, 205, 159],
  nightLine: [241, 221, 158],
  nightMark: [255, 134, 185],
  nightGlow: [255, 102, 166],
  lamp: [255, 244, 199],
  mark: [181, 19, 95],
  paperSoft: [36, 68, 77],
  leaf: [240, 215, 136],
  leafMark: [181, 19, 95],
};

/** WCAG 2.2 AA: 4.5 for text, 3 for large text and for lines that carry meaning. */
const TEXT = 4.5;
const LARGE = 3;
/** Ink is the text on every white card and the ground of the night, so it has to be properly dark. */
const STRONG = 8;
/** A lit window is warm, whatever the colour of the night. */
const LAMPLIGHT: Rgb = [255, 236, 170];

type Test = (colour: Rgb) => boolean;
const on = (ground: Rgb, needs: number): Test => (colour) => contrast(colour, ground) >= needs;
const both = (a: Test, b: Test): Test => (colour) => a(colour) && b(colour);

/** `text`, thinned with `ground` by up to `most` for as long as it passes. */
function thin(text: Rgb, ground: Rgb, most: number, passes: Test): Rgb {
  for (let share = most; share > 0.005; share -= 0.01) {
    const candidate = parseHex(toHex(blend(text, ground, share)));
    if (passes(candidate)) return candidate;
  }
  return text;
}

/** Ink where it can be read, or else the light text of the night. On middling land, whichever can be pushed far enough. */
function textFor(land: Rgb, ink: Rgb, nightText: Rgb): Rgb {
  const readable = on(land, TEXT);
  if (readable(ink)) return ink;
  if (readable(nightText)) return nightText;
  return contrast(BLACK, land) >= contrast(WHITE, land) ? shade(ink, 'darker', readable) : shade(nightText, 'lighter', readable);
}

/** The light text of the night: a pale tint of the land. */
function paleOf(land: Rgb, ink: Rgb): Rgb {
  const [hue, saturation] = toHsl(land);
  return shade(fromHsl([hue, Math.min(saturation, 0.8), 0.9]), 'lighter', on(ink, 9));
}

/** The paper between land and water (`sea` 0 to 1), as day turns to night (`dark` 0 to 1). The shader in src/gl/composite.ts does the same. */
export function paper(inks: Pick<Palette, 'land' | 'water' | 'dayMark' | 'dusk' | 'nightPaper'>, sea: number, dark: number): Rgb {
  const day = blend(inks.land, inks.water, sea);
  return blend(blend(day, blend(day, inks.dayMark, inks.dusk), smoothstep(0, 0.52, dark)), inks.nightPaper, smoothstep(0.3, 1, dark));
}

type Twilight = Pick<Palette, 'dusk' | 'nightfall'>;
/** Few enough that colours can follow a finger on the picker. */
const HOURS = Array.from({ length: 61 }, (_, i) => i / 60);
const DUSKS = [0.5, 0.4, 0.3, 0.2, 0.1];

/** The best moment for text to change colour, and the weakest contrast that is left then. */
function bestNightfall(inks: Omit<Palette, 'nightfall'>): { readonly nightfall: number; readonly weakest: number } {
  const papers = HOURS.map((hour) => [0, 1].map((sea) => luminance(paper(inks, sea, hour))));
  const weakest = (text: number): number[] => papers.map((grounds) => Math.min(...grounds.map((ground) => ratio(text, ground))));
  const [byDay, byNight] = [weakest(luminance(inks.dayText)), weakest(luminance(inks.nightText))];
  return HOURS.slice(0, -1)
    .map((hour, i) => ({ nightfall: hour + 0.5 / 60, weakest: Math.min(...byDay.slice(0, i + 1), ...byNight.slice(i + 1)) }))
    .reduce((best, next) => (next.weakest > best.weakest ? next : best));
}

/** As much of the accent as dusk can take without making text much harder to read than a plain nightfall would. */
function twilightFor(inks: Omit<Palette, keyof Twilight>): Twilight {
  const plain = { dusk: 0, ...bestNightfall({ ...inks, dusk: 0 }) };
  const enough = Math.min(TEXT, plain.weakest * 0.92);
  for (const dusk of DUSKS) {
    const { nightfall, weakest } = bestNightfall({ ...inks, dusk });
    if (weakest >= enough) return { dusk, nightfall };
  }
  return { dusk: plain.dusk, nightfall: plain.nightfall };
}

function mixPalette(land: Rgb, wantedWater: Rgb, ink: Rgb, wantedMark: Rgb): Palette {
  const nightText = paleOf(land, ink);
  const dayText = textFor(land, ink, nightText);
  const isDark = contrast(dayText, BLACK) > contrast(dayText, WHITE);
  const legible: Test = (ground) => contrast(dayText, ground) >= TEXT;
  const water = shade(wantedWater, isDark ? 'darker' : 'lighter', legible);
  const everywhere = both(on(land, TEXT), on(water, TEXT));
  const inkDeep = blend(ink, BLACK, 0.3);
  const mark = shade(wantedMark, 'darker', on(WHITE, TEXT));
  const leaf = shade(land, 'lighter', on(ink, 7));
  const inks = {
    land,
    water,
    waterLight: isDark ? thin(water, WHITE, 0.15, legible) : blend(water, WHITE, 0.58),
    ink,
    inkDeep,
    inkSoft: thin(ink, water, 0.16, on(nightText, TEXT)),
    nightPaper: blend(ink, inkDeep, 0.5),
    dayText,
    daySoft: thin(dayText, land, 0.13, everywhere),
    dayFaint: thin(dayText, land, 0.2, everywhere),
    dayMark: shade(wantedMark, isDark ? 'lighter' : 'darker', both(on(land, TEXT), on(water, LARGE))),
    nightText,
    nightSoft: thin(nightText, ink, 0.14, on(ink, TEXT)),
    nightLine: shade(blend(land, nightText, 0.5), 'lighter', on(ink, 7)),
    nightMark: shade(wantedMark, 'lighter', on(ink, 6)),
    nightGlow: shade(wantedMark, 'lighter', on(ink, TEXT)),
    lamp: blend(nightText, LAMPLIGHT, 0.65),
    mark,
    paperSoft: thin(ink, WHITE, 0.14, on(WHITE, TEXT)),
    leaf,
    leafMark: shade(mark, 'darker', on(leaf, LARGE)),
  };
  return { ...inks, ...twilightFor(inks) };
}

/** What is not quite as it was picked, because it could not be read: `text` is the text on land and water by day. */
export type Change = 'water' | 'ink' | 'text' | 'mark';

export interface Derived {
  readonly palette: Palette;
  readonly changed: readonly Change[];
}

export const samePicks = (a: Picks, b: Picks): boolean =>
  (Object.keys(CHART_PICKS) as (keyof Picks)[]).every((key) => a[key].toLowerCase() === b[key].toLowerCase());

export function derive(picks: Picks): Derived {
  if (samePicks(picks, CHART_PICKS)) return { palette: CHART, changed: [] };
  const [land, water, wantedInk, mark] = [parseHex(picks.land), parseHex(picks.water), parseHex(picks.ink), parseHex(picks.mark)];
  const ink = shade(wantedInk, 'darker', on(WHITE, STRONG));
  const palette = mixPalette(land, water, ink, mark);
  const kept: Readonly<Record<Change, boolean>> = { water: palette.water === water, ink: ink === wantedInk, text: palette.dayText === ink, mark: palette.dayMark === mark };
  return { palette, changed: (Object.keys(kept) as Change[]).filter((what) => !kept[what]) };
}

/** Values of the custom properties in src/styles/tokens.css. */
export const cssOf = (p: Palette): Readonly<Record<string, string>> => ({
  '--land': toHex(p.land),
  '--water': toHex(p.water),
  '--ink': toHex(p.ink),
  '--mark': toHex(p.mark),
  '--leaf': toHex(p.leaf),
  '--leaf-mark': toHex(p.leafMark),
  '--day-text': toHex(p.dayText),
  '--day-soft': toHex(p.daySoft),
  '--day-faint': toHex(p.dayFaint),
  '--day-mark': toHex(p.dayMark),
  '--night-text': toHex(p.nightText),
  '--night-soft': toHex(p.nightSoft),
  '--night-mark': toHex(p.nightMark),
  '--night-field': toHex(p.nightText, 0.62),
  '--night-glow': toHex(p.nightMark, 0.3),
  '--paper-soft': toHex(p.paperSoft),
  '--paper-rule': toHex(p.ink, 0.3),
  '--paper-frame': toHex(p.ink, 0.45),
});

/** Storage can hold anything: an older version's data, or what somebody typed into it. */
export function readPicks(value: unknown): Picks | null {
  if (typeof value !== 'object' || value === null) return null;
  const { land, water, ink, mark } = value as Readonly<Record<string, unknown>>;
  return isHex(land) && isHex(water) && isHex(ink) && isHex(mark) ? { land, water, ink, mark } : null;
}
