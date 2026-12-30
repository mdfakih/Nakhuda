import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { nightAt, paperAt } from '../../src/motion/dusk';
import { isDark } from '../../src/motion/header';
import { BLACK, WHITE, blend, contrast, fromHsl, isHex, parseHex, shade, toHex, toHsl, type Rgb } from '../../src/theme/colour';
import { CHART, CHART_PICKS, cssOf, derive, readPicks, samePicks, type Palette, type Picks } from '../../src/theme/palette';
import { PRESETS } from '../../src/theme/presets';
import { mapRecolour, matrixValues, sheetRecolour, type Affine } from '../../src/theme/recolour';

const rgbOf = (text: string): Rgb => text.match(/\d+/g)!.map(Number) as unknown as Rgb;
const paint = (m: Affine, [r, g, b]: Rgb): Rgb => m.map(([x, y, z, w]) => x * r + y * g + z * b + w * 255) as unknown as Rgb;
const near = (a: Rgb, b: Rgb): number => Math.max(...a.map((v, i) => Math.abs(v - b[i]!)));

/** The same picks on every run, spread over all colours, however little sense they make together. */
function wildPicks(count: number): Picks[] {
  let seed = 7;
  const next = (): string => {
    seed = (seed * 48_271) % 2_147_483_647;
    return `#${(seed % 0x1000000).toString(16).padStart(6, '0')}`;
  };
  return Array.from({ length: count }, () => ({ land: next(), water: next(), ink: next(), mark: next() }));
}
const EXTREMES = ['#000000', '#ffffff', '#808080', '#767676', '#ff0000', '#0000ff'].flatMap((land) =>
  ['#000000', '#ffffff', '#7f7f7f'].map((other) => ({ land, water: other, ink: other, mark: land })));

/** Every pair of text and ground that the style sheets and the canvas put together. */
function weakPairs(p: Palette): string[] {
  const pairs: readonly (readonly [string, Rgb, Rgb, number])[] = [
    ['text on land', p.dayText, p.land, 4.5], ['text on water', p.dayText, p.water, 4.5], ['text on light water', p.dayText, p.waterLight, 4.5],
    ['soft text on land', p.daySoft, p.land, 4.5], ['soft text on water', p.daySoft, p.water, 4.5],
    ['credit on land', p.dayFaint, p.land, 4.5], ['credit on water', p.dayFaint, p.water, 4.5],
    ['accent on land', p.dayMark, p.land, 4.5], ['accent on water', p.dayMark, p.water, 3],
    ['text on white', p.ink, WHITE, 7], ['soft text on white', p.paperSoft, WHITE, 4.5], ['accent on white', p.mark, WHITE, 4.5],
    ['text on a leaf', p.ink, p.leaf, 4.5], ['soft text on a leaf', p.paperSoft, p.leaf, 4.5], ['focus ring on a leaf', p.leafMark, p.leaf, 3],
    ['text at night', p.nightText, p.ink, 7], ['text on night water', p.nightText, p.inkSoft, 4.5], ['soft text at night', p.nightSoft, p.ink, 4.5], ['accent at night', p.nightMark, p.ink, 4.5],
  ];
  return pairs.flatMap(([name, text, ground, needs]) => (contrast(text, ground) < needs ? [`${name}: ${contrast(text, ground).toFixed(2)} of ${needs}`] : []));
}

describe('colours', () => {
  it('reads and writes hex, and refuses anything else', () => {
    expect(parseHex('#0B2a33')).toEqual([11, 42, 51]);
    expect(toHex([11, 42, 51])).toBe('#0b2a33');
    expect(toHex([11, 42, 51], 0.3)).toBe('#0b2a334d');
    expect(toHex([-4, 300, 0.4])).toBe('#00ff00');
    for (const wrong of ['0b2a33', '#fff', '#0b2a3g', 'red', '', null, 7]) expect(isHex(wrong), String(wrong)).toBe(false);
    expect(() => parseHex('red')).toThrow(RangeError);
  });

  it('measures contrast as WCAG does', () => {
    expect(contrast(BLACK, WHITE)).toBeCloseTo(21, 5);
    expect(contrast(WHITE, parseHex('#767676'))).toBeCloseTo(4.54, 2);
  });

  it('goes to hue and back', () => {
    for (const hex of ['#f0d788', '#8cc6d6', '#0b2a33', '#b5135f', '#000000', '#ffffff', '#777777', '#00ff00', '#0000ff']) {
      expect(toHex(fromHsl(toHsl(parseHex(hex)))), hex).toBe(hex);
    }
  });

  it('shades a colour only as far as it has to', () => {
    const magenta = parseHex('#b5135f');
    expect(shade(magenta, 'darker', () => true)).toBe(magenta);
    const lighter = shade(magenta, 'lighter', (c) => contrast(c, BLACK) >= 7);
    expect(contrast(lighter, BLACK)).toBeGreaterThanOrEqual(7);
    expect(contrast(lighter, BLACK)).toBeLessThan(7.6);
    expect(shade(magenta, 'darker', () => false)).toEqual(BLACK);
    expect(shade(magenta, 'lighter', () => false)).toEqual(WHITE);
  });
});

describe('palettes', () => {
  it('starts from the colours in the style sheet', () => {
    const sheet = readFileSync('src/styles/tokens.css', 'utf8');
    const written = Object.fromEntries([...sheet.matchAll(/(--[a-z-]+): (#[0-9a-f]{6,8});/g)].map(([, name, value]) => [name, value]));
    expect(cssOf(CHART)).toEqual(Object.fromEntries(Object.keys(cssOf(CHART)).map((name) => [name, written[name]])));
  });

  it('gives the original colours back untouched', () => {
    expect(derive(CHART_PICKS)).toEqual({ palette: CHART, changed: [] });
    expect(derive({ ...CHART_PICKS, land: '#F0D788' }).palette).toBe(CHART);
    expect(weakPairs(CHART)).toEqual([]);
  });

  it('keeps every text readable, whatever is picked', () => {
    for (const picks of [...wildPicks(800), ...EXTREMES]) expect(weakPairs(derive(picks).palette), JSON.stringify(picks)).toEqual([]);
  }, 20_000);

  it('never changes the land that was picked, and says what else it had to change', () => {
    for (const picks of wildPicks(200)) expect(toHex(derive(picks).palette.land)).toBe(picks.land);
    expect(derive({ ...CHART_PICKS, water: '#123456' }).changed).toContain('water');
    expect(derive({ ...CHART_PICKS, water: '#cfe6ec', ink: '#2a7f95' }).changed).toEqual(['ink']);
  });

  it('turns the text light on dark land', () => {
    const { palette } = derive({ land: '#123a6b', water: '#1d5490', ink: '#0a1c36', mark: '#ffc857' });
    expect(contrast(palette.dayText, BLACK)).toBeGreaterThan(12);
    expect(contrast(palette.leaf, WHITE)).toBeLessThan(3);
    expect(derive({ ...CHART_PICKS, land: '#14213d' }).changed).toEqual(['water', 'text', 'mark']);
  });

  it('takes only four proper colours from storage', () => {
    expect(readPicks({ ...CHART_PICKS, more: 1 })).toEqual(CHART_PICKS);
    for (const wrong of [null, undefined, 'x', [], {}, { ...CHART_PICKS, ink: 'url(x)' }, { land: '#ffffff' }]) expect(readPicks(wrong)).toBeNull();
    expect(samePicks(CHART_PICKS, { ...CHART_PICKS, land: '#F0D788' })).toBe(true);
    expect(samePicks(CHART_PICKS, { ...CHART_PICKS, land: '#f0d789' })).toBe(false);
  });
});

/** The weakest contrast that text has with the paper behind it on the way from day through dusk to night. */
const worstAtDusk = (p: Palette): number =>
  Math.min(...[0, 0.5, 1].flatMap((sea) => Array.from({ length: 401 }, (_, i) => {
    const night = i / 400;
    return contrast(isDark(night, 0.5, p) ? p.nightText : p.dayText, rgbOf(paperAt(night, sea, 0.5, p)));
  })));

describe('dusk in new colours', () => {
  /** Between dark text by day and light text by night the paper has to cross the middle, where nothing reaches more than about 4. */
  it('never loses the text, whatever is picked', () => {
    for (const picks of [...wildPicks(300), ...EXTREMES]) expect(worstAtDusk(derive(picks).palette), JSON.stringify(picks)).toBeGreaterThan(2.4);
  });
  it('keeps light text clear where the land is dark already', () => {
    for (const mark of ['#ffffff', '#ffee00', '#00ffcc']) {
      expect(worstAtDusk(derive({ land: '#14213d', water: '#1c3a5e', ink: '#0a1020', mark }).palette)).toBeGreaterThan(4);
    }
  });
});

describe('ready-made themes', () => {
  it('begins with the original, and names each once', () => {
    expect(PRESETS[0]!.picks).toEqual(CHART_PICKS);
    expect(new Set(PRESETS.map(({ name }) => name)).size).toBe(PRESETS.length);
    expect(PRESETS.length).toBeGreaterThanOrEqual(8);
  });

  for (const { name, picks } of PRESETS) {
    it(`${name} needs no correction and can be read at every hour`, () => {
      const { palette, changed } = derive(picks);
      expect(changed.filter((what) => what === 'water' || what === 'ink')).toEqual([]);
      expect(weakPairs(palette)).toEqual([]);
      expect(worstAtDusk(palette)).toBeGreaterThanOrEqual(3);
    });
  }

  it('lets the canvas and the page agree on the paper', () => {
    const { palette } = derive(PRESETS[1]!.picks);
    expect(nightAt(0, 0.5)).toBe(0);
    expect(near(rgbOf(paperAt(0, 0, 0.5, palette)), palette.land)).toBeLessThanOrEqual(0.5);
    expect(near(rgbOf(paperAt(0, 1, 0.5, palette)), palette.water)).toBeLessThanOrEqual(0.5);
  });
});

describe('drawings in new colours', () => {
  it('stay as they are in the original theme', () => {
    for (const matrix of [mapRecolour(CHART), sheetRecolour(CHART)]) {
      for (const colour of [CHART.land, CHART.water, CHART.ink, CHART.mark, WHITE]) expect(near(paint(matrix, colour), colour)).toBeLessThan(0.01);
    }
  });

  for (const { name, picks } of PRESETS) {
    it(`${name}: the map takes the new colours exactly, the sheets keep white paper and dark lines`, () => {
      const { palette: p } = derive(picks);
      const map = mapRecolour(p);
      expect(near(paint(map, CHART.land), p.land)).toBeLessThan(0.5);
      expect(near(paint(map, CHART.water), p.water)).toBeLessThan(0.5);
      expect(near(paint(map, CHART.ink), p.dayText)).toBeLessThan(0.5);
      const sheet = sheetRecolour(p);
      expect(near(paint(sheet, WHITE), WHITE)).toBeLessThan(1);
      expect(near(paint(sheet, CHART.ink), p.ink)).toBeLessThan(1);
    });
  }

  it('writes the matrix the way SVG reads it', () => {
    const values = matrixValues([[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0.5]]).split(' ').map(Number);
    expect(values).toEqual([1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0.5, 0, 0, 0, 1, 0]);
  });

  it('refuses colours that do not span the space', () => {
    const grey: Rgb = [128, 128, 128];
    expect(() => mapRecolour(CHART, { ...CHART, land: grey, water: grey })).toThrow('independent');
  });

  it('blends evenly', () => {
    expect(blend([0, 0, 0], [10, 20, 30], 0.5)).toEqual([5, 10, 15]);
  });
});
