import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { measureScreen, plainScreen, roomsFor, type Room, type Subject, type Text } from '../../src/motion/room';
import { createScore, type SceneName } from '../../src/motion/score';

const SUBJECTS: readonly Subject[] = ['word', 'boat', 'roof', 'orion', 'enclave', 'sheets', 'sheetsAlone'];
const all = (text: Text): Record<Subject, Text> => Object.fromEntries(SUBJECTS.map((s) => [s, text])) as Record<Subject, Text>;

describe('room for a drawing', () => {
  it('is beside the text on a wide screen, and ends above the note', () => {
    const text = { left: 50, top: 200, right: 480, bottom: 500 };
    const note = { left: 700, top: 540, right: 1100, bottom: 590 };
    const { orion } = roomsFor(all({ text, note }), 72, 1366, 625, true);
    expect(orion.left).toBeGreaterThan(text.right);
    expect(orion.right).toBeLessThan(1366 - 60);
    expect(orion).toMatchObject({ top: 72 });
    expect(orion.bottom).toBeLessThan(note.top);
  });
  it('is between the note and the text on an upright one', () => {
    const { orion, word } = { ...roomsFor(all({ text: { left: 20, top: 330, right: 340, bottom: 560 }, note: { left: 20, top: 64, right: 340, bottom: 100 } }), 60, 360, 560, false) };
    expect(orion.top).toBeGreaterThan(100);
    expect(orion.bottom).toBeLessThan(330);
    expect(word.right - word.left).toBeGreaterThan(320);
  });
  it('never shrinks to nothing', () => {
    const { word } = roomsFor(all({ text: { left: 0, top: 80, right: 280, bottom: 480 } }), 60, 280, 480, false);
    expect(word.bottom - word.top).toBeGreaterThanOrEqual(90);
  });
  it('is where the camera puts the drawing', () => {
    const phone = plainScreen(360, 560);
    const high: Room = { left: 0, top: 60, right: 360, bottom: 260 };
    const order: readonly SceneName[] = ['hero', 'name', 'hull', 'passage', 'orion', 'enclave', 'stages', 'conditions', 'practice', 'contact'];
    const at = (scene: SceneName, p: number): number => (order.indexOf(scene) + p) * 1000;
    const score = createScore(at, { ...phone, rooms: { ...phone.rooms, orion: high } });
    // The middle of the room is 160 px from the top of 560: 0.43 of the way from the middle to the upper edge.
    const { shift } = score(at('orion', 0.5));
    expect(shift[0]).toBeCloseTo(0);
    expect(shift[1]).toBeCloseTo(1 - 320 / 560);
  });
});

describe('measuring the page', () => {
  class Box {
    readonly offsetParent: Box | null;
    readonly classList: { contains: (name: string) => boolean };
    constructor(readonly offsetLeft: number, readonly offsetTop: number, readonly offsetWidth: number, readonly offsetHeight: number, parent: Box | null = null, name = '') {
      this.offsetParent = parent;
      this.classList = { contains: (n) => n === name };
    }
  }
  const pin = new Box(0, 5000, 1440, 900, null, 'pin');
  const slot = new Box(58, 190, 432, 496, pin);
  const page = {
    querySelector: (selector: string) =>
      selector === '.site-header' ? new Box(0, 0, 1440, 72)
      : selector.includes('.record-front') ? new Box(0, 0, 432, 496, new Box(0, 0, 432, 496, slot))
      : selector.includes('.caption') ? new Box(900, 820, 432, 50, pin)
      : new Box(58, 300, 528, 280, pin),
  } as unknown as ParentNode;

  beforeEach(() => {
    vi.stubGlobal('HTMLElement', Box);
    vi.stubGlobal('document', { documentElement: {} });
    vi.stubGlobal('getComputedStyle', () => ({ fontSize: '20px' }));
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('adds up offsets as far as the pinned screen', () => {
    const { rooms, unit, wide } = measureScreen(page, 1440, 900);
    expect({ unit, wide }).toEqual({ unit: 1.25, wide: true });
    expect(rooms.word.left).toBeCloseTo(58 + 528 + 1440 * 0.03);
    expect(rooms.orion.left).toBeCloseTo(58 + 432 + 1440 * 0.03);
    expect(rooms.orion.bottom).toBe(820 - 14);
  });
  it('says what is missing', () => {
    expect(() => measureScreen({ querySelector: () => null } as unknown as ParentNode, 1440, 900)).toThrow(/Missing/);
  });
});
