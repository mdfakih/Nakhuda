import { describe, expect, it } from 'vitest';
import { urduPlace, type LettersSource } from '../../src/gl/letters';
import wordPath from '../../src/data/word-path.json';

const [, , WIDE = 1, HIGH = 1] = wordPath.viewBox.split(' ').map(Number);
const phone: LettersSource = { text: 'Nakhuda', font: '', spacing: 0, x: 16, baseline: 640, width: 350, capHeight: 64, ceiling: 72, floor: 655 };
const laptop: LettersSource = { ...phone, x: 58, baseline: 563, width: 1220, capHeight: 222, floor: 612 };

describe('urduPlace', () => {
  it.each([['phone', phone], ['laptop', laptop]])('keeps the whole word clear of the text around it on a %s', (_, source) => {
    const { top, scale } = urduPlace(source, WIDE, HIGH);
    expect(top).toBeGreaterThanOrEqual(source.ceiling);
    expect(top + HIGH * scale).toBeLessThanOrEqual(source.floor + 0.001);
    expect(HIGH * scale).toBeGreaterThan(source.capHeight * 2);
  });

  it('stands on the middle of the Latin name', () => {
    const { left, scale } = urduPlace(phone, WIDE, HIGH);
    expect(left + (WIDE * scale) / 2).toBeCloseTo(phone.x + phone.width / 2);
  });

  it('copes with a window that leaves no room', () => {
    const { scale } = urduPlace({ ...phone, ceiling: 700 }, WIDE, HIGH);
    expect(scale).toBeGreaterThan(0);
  });
});
