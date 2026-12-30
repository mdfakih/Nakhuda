import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { sheetSources } from '../../classic/src/stage-list.ts';
import { ESTATES, countWindows, drawEstate, windowsOf } from '../../scripts/classic/estates.mjs';
import { BLACK, COVER, MADDER, PRINT, printIn } from '../../scripts/classic/inks.mjs';
import { LENGTH, drawStreet } from '../../scripts/classic/street.mjs';
import { Board, INK, WHITE } from '../../scripts/drawings/lib/sheet.mjs';
import { ENCLAVE, ORION, panesOf } from '../../src/forms/blocks.ts';

const drawn = (make: (board: InstanceType<typeof Board>) => { width: number; height: number }): string => {
  const board = new Board(null);
  const { width, height } = make(board);
  return board.svg(Math.round(width), Math.round(height), 'Title', null);
};

describe('the project drawings', () => {
  it('have one window for each unit on the register', () => {
    expect(countWindows(ESTATES['suncity-orion'])).toBe(64);
    expect(countWindows(ESTATES['royal-enclave'])).toBe(197);
  });

  it('arrange the count as the moving site does', () => {
    for (const [mine, theirs] of [[ESTATES['suncity-orion'], ORION], [ESTATES['royal-enclave'], ENCLAVE]] as const) {
      expect(mine.units).toBe(theirs.units);
      expect(countWindows(mine)).toBe(panesOf(theirs).length);
      expect(mine.blocks.map(({ floors, bays }) => [floors, bays])).toEqual(theirs.blocks.map(({ floors, bays }) => [floors, bays]));
    }
  });

  it('leave out the window where the door is', () => {
    expect(windowsOf({ floors: 2, bays: 3, entrance: 1 })).toEqual([[0, 2], [0, 1, 2]]);
    expect(windowsOf({ floors: 1, bays: 2, entrance: 0 })).toEqual([[0, 1]]);
  });

  it('share one height, so that they line up side by side', () => {
    const sizes = Object.values(ESTATES).flatMap((estate) => [estate.narrow, estate.wide].map((metres) => drawEstate(new Board(null), estate, metres)));
    expect(new Set(sizes.map(({ height }) => height)).size).toBe(1);
    expect(sizes.map(({ width }) => width)).toEqual([960, 1680, 1680, 1680]);
  });
});

describe('the street', () => {
  it('draws only the piece that is asked for', () => {
    const [whole, piece] = [drawn((board) => drawStreet(board)), drawn((board) => drawStreet(board, 29.6, 36))];
    expect(whole).toContain(`viewBox="0 0 ${LENGTH * 22} `);
    expect(piece).toContain('viewBox="0 0 792 ');
    expect(piece.length).toBeLessThan(whole.length);
  });
});

describe('printIn', () => {
  it('swaps every ink, in either case, and leaves the shapes alone', () => {
    expect(printIn(PRINT, `<path fill="${INK}" d="M0 0"/><path stroke="${INK.toLowerCase()}"/>`)).toBe(`<path fill="${BLACK}" d="M0 0"/><path stroke="${BLACK}"/>`);
    expect(printIn(COVER, WHITE)).toBe(MADDER);
  });

  it('stops at an ink it does not know', () => {
    expect(() => printIn(PRINT, 'fill="#123456"')).toThrow(/#123456/);
  });
});

describe('the pages of the classic site', () => {
  const read = (file: string) => readFileSync(file, 'utf8');

  it('use the same two inks as the drawings', () => {
    const tokens = read('classic/styles/tokens.css').toUpperCase();
    expect(tokens).toContain(`--MADDER: ${MADDER.toUpperCase()}`);
    expect(tokens).toContain(`--BLACK: ${BLACK.toUpperCase()}`);
    expect(read('classic/partials/head.html')).toContain(`content="${MADDER}"`);
    expect(read('classic/public/drawings/street.svg')).toContain(MADDER);
  });

  it('name the same drawing files in the page and in the script', () => {
    expect(read('classic/index.html')).toContain(`srcset="${sheetSources('1')}"`);
    for (const stage of [1, 2, 3, 4, 5, 6, 7]) expect(read('classic/stages/index.html')).toContain(`srcset="${sheetSources(String(stage))}"`);
  });

  it('say the same about the projects as the moving site', () => {
    const moving = read('index.html');
    for (const page of ['suncity-orion', 'royal-enclave']) {
      const register = read(`classic/projects/${page}/index.html`).split('id="register"')[1] ?? '';
      const facts = [...register.matchAll(/<dt>(.*?)<\/dt><dd>(.*?)<\/dd>/g)].map((match) => String(match[2]));
      expect(facts.length).toBeGreaterThan(6);
      for (const fact of facts.filter((text) => !text.startsWith('64'))) expect(moving, fact).toContain(`<dd>${fact}</dd>`);
    }
  });
});
