/**
 * The classic site is printed in two inks, black and madder. Drawings are made with the chart inks of the other design
 * (scripts/drawings/lib/sheet.mjs) and then printed in one of the two sets below. classic/styles/tokens.css holds the same values.
 */
import { BUFF, INK, MAGENTA, PALE, SHOAL, WHITE } from '../drawings/lib/sheet.mjs';

export const MADDER = '#651A23';
export const BLACK = '#1D1817';

/** On white pages. */
export const PRINT = { [INK]: BLACK, [MAGENTA]: '#8C2430', [SHOAL]: '#CDB9B5', [PALE]: '#EEE6E4', [BUFF]: '#E6CFC8', [WHITE]: '#FFFFFF' };
/** On madder. White paper turns into the ground, so that a wall still hides what is behind it. */
export const COVER = { [INK]: '#F4E4DF', [MAGENTA]: '#FFFFFF', [SHOAL]: '#8E454C', [PALE]: '#76272F', [BUFF]: '#E3B7A6', [WHITE]: MADDER };

/** Swaps every ink of a drawing in one pass. An ink that the set does not know stops the build. */
export function printIn(set, svg) {
  return svg.replace(/#[0-9a-f]{6}\b/gi, (ink) => {
    const found = set[ink.toUpperCase()];
    if (!found) throw new Error(`No ink for ${ink}`);
    return found;
  });
}
