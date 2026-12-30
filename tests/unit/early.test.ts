import { describe, expect, it } from 'vitest';
import { announceEarly, earlyAddresses } from '../../build/early';

const bundle = {
  a: { type: 'chunk', name: 'index', fileName: 'assets/index-1.js' },
  b: { type: 'asset', names: ['word.bin'], fileName: 'assets/word-2.bin' },
  c: { type: 'chunk', name: 'stage', fileName: 'assets/stage-3.js' },
  d: { type: 'asset', names: ['city.bin'], fileName: 'assets/city-4.bin' },
} as const;

describe('early requests', () => {
  it('lists the drawing code first, then its data', () => {
    expect(earlyAddresses(bundle)).toEqual(['/assets/stage-3.js', '/assets/city-4.bin', '/assets/word-2.bin']);
  });

  it('stops the build when a file has been renamed', () => {
    const { d: _, ...withoutCity } = bundle;
    expect(() => earlyAddresses(withoutCity)).toThrow('city.bin');
  });

  it('hands the list to the boot script', () => {
    const html = announceEarly('<head><script src="/boot.js"></script></head>', ['/a.js', '/b.bin']);
    expect(html).toBe('<head><script src="/boot.js" data-early="/a.js /b.bin"></script></head>');
    expect(() => announceEarly('<head></head>', [])).toThrow('boot.js');
  });
});
