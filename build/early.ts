/**
 * Tells public/boot.js what the moving page is going to load. Without this a browser finds out one step at a time: the
 * page names its script, the script names the drawing code, and that names the map. On a slow line every step is a wait.
 */
import type { Plugin } from 'vite';

const BOOT = '<script src="/boot.js">';
const DRAWING_CODE = 'stage';
const DATA = ['city.bin', 'word.bin'];

interface Built {
  readonly type: 'asset' | 'chunk';
  readonly fileName: string;
  readonly name?: string | undefined;
  readonly names?: readonly string[];
}

/** Addresses of the drawing code and its data, in the order they are needed. */
export function earlyAddresses(bundle: Readonly<Record<string, Built>>): string[] {
  const files = Object.values(bundle);
  const addressOf = (what: string, found: Built | undefined): string => {
    // A renamed file would otherwise only make the site slower, and nobody would notice.
    if (!found) throw new Error(`build/early.ts: the build has no ${what}`);
    return `/${found.fileName}`;
  };
  return [
    addressOf(DRAWING_CODE, files.find((f) => f.type === 'chunk' && f.name === DRAWING_CODE)),
    ...DATA.map((name) => addressOf(name, files.find((f) => f.type === 'asset' && f.names?.includes(name)))),
  ];
}

export function announceEarly(html: string, addresses: readonly string[]): string {
  if (!html.includes(BOOT)) throw new Error(`build/early.ts: the page has no ${BOOT}`);
  return html.replace(BOOT, `<script src="/boot.js" data-early="${addresses.join(' ')}">`);
}

export function earlyRequests(): Plugin {
  return {
    name: 'early-requests',
    transformIndexHtml: {
      order: 'post',
      handler: (html, { path, bundle }) => (bundle && path === '/index.html' ? announceEarly(html, earlyAddresses(bundle as Readonly<Record<string, Built>>)) : html),
    },
  };
}
