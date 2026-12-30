/**
 * A small HTML template step for Vite, so shared parts and client facts live in one place.
 *   <!-- @include header -->                          partials/header.html
 *   {{practice.name}}                                 value from src/content/practice.json, escaped for HTML,
 *                                                     or for JSON when it stands inside a <script>
 *   <!-- @if practice.email --> … <!-- @endif -->     kept only when the fact is present (@unless: when missing)
 * Anything unknown, empty or unbalanced stops the build, so a page can never print "null".
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { HtmlTagDescriptor, Plugin } from 'vite';
import { findGaps } from '../scripts/preflight.mjs';

export interface TemplateOptions {
  readonly scope: Readonly<Record<string, unknown>>;
  readonly partial: (name: string) => string | undefined;
}
interface PracticeFacts {
  readonly email: string | null;
  readonly siteUrl: string | null;
  /** Both set by scripts/build-host.mjs. `samples` names the facts that are made up. */
  readonly preview?: boolean;
  readonly samples?: string | null;
}

const TOKEN = /<!--\s*@(include|if|unless|endif)(?:\s+([\w.-]+))?\s*-->|\{\{\s*([\w.]+)\s*\}\}/g;
const ENTITIES: Readonly<Record<string, string>> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const DAY = 86_400_000;

export const escapeHtml = (text: string): string => text.replace(/[&<>"']/g, (character) => ENTITIES[character] ?? character);

/** Safe inside a JSON string in a script element: "<" is coded, so no value can close the tag. */
const escapeJson = (text: string): string => JSON.stringify(text).slice(1, -1).replaceAll('<', '\\u003c');

const endsInsideScript = (html: string): boolean => html.lastIndexOf('<script') > html.lastIndexOf('</script');

function lookup(scope: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((value, key) => {
    if (typeof value !== 'object' || value === null || !Object.hasOwn(value, key)) throw new Error(`Unknown value "${path}" in a page template`);
    return (value as Record<string, unknown>)[key];
  }, scope);
}

const isPresent = (value: unknown): boolean =>
  value !== null && value !== undefined && value !== false && value !== '' && !(Array.isArray(value) && value.length === 0);

function requireValue(scope: unknown, path: string): string {
  const value = lookup(scope, path);
  if (!isPresent(value)) throw new Error(`"${path}" is empty. Wrap it in <!-- @if ${path} --> … <!-- @endif -->`);
  return String(value);
}

export function renderTemplate(source: string, options: TemplateOptions, trail: readonly string[] = []): string {
  const conditions: boolean[] = [];
  let output = '';
  let position = 0;
  for (const match of source.matchAll(TOKEN)) {
    const [token, command, argument = '', key] = match;
    const visible = conditions.every(Boolean);
    if (visible) output += source.slice(position, match.index);
    position = match.index + token.length;
    if (key) {
      if (visible) output += (endsInsideScript(output) ? escapeJson : escapeHtml)(requireValue(options.scope, key));
    } else if (command === 'include') {
      if (visible) output += renderPartial(argument, options, trail);
    } else if (command === 'endif') {
      if (!conditions.length) throw new Error('Found an @endif with no @if before it');
      conditions.pop();
    } else {
      conditions.push(isPresent(lookup(options.scope, argument)) === (command === 'if'));
    }
  }
  if (conditions.length) throw new Error('An @if or @unless has no @endif');
  return output + source.slice(position);
}

function renderPartial(name: string, options: TemplateOptions, trail: readonly string[]): string {
  if (trail.includes(name)) throw new Error(`Partials include each other: ${[...trail, name].join(' > ')}`);
  const source = options.partial(name);
  if (source === undefined) throw new Error(`No partial named "${name}"`);
  return renderTemplate(source.trimEnd(), options, [...trail, name]);
}

const origin = (siteUrl: string): string => siteUrl.replace(/\/$/, '');

export function pageAddress(path: string, siteUrl: string | null): string | null {
  if (!siteUrl || path === '/404.html') return null;
  return origin(siteUrl) + path.replace(/index\.html$/, '');
}

export function sitemap(paths: readonly string[], siteUrl: string, date: string): string {
  const entries = paths
    .flatMap((path) => pageAddress(path, siteUrl) ?? [])
    .map((address) => `  <url><loc>${escapeHtml(address)}</loc><lastmod>${date}</lastmod></url>`);
  return ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">', ...entries, '</urlset>', ''].join('\n');
}

/** RFC 9116. Expires after 300 days: rebuild and redeploy the site at least every nine months. */
export function securityTxt({ email, siteUrl }: PracticeFacts, now: Date): string | null {
  if (!email || !siteUrl) return null;
  return [
    `Contact: mailto:${email}`,
    `Expires: ${new Date(now.getTime() + 300 * DAY).toISOString()}`,
    'Preferred-Languages: en',
    `Canonical: ${origin(siteUrl)}/.well-known/security.txt`,
    '',
  ].join('\n');
}

const addressTags = (address: string): HtmlTagDescriptor[] => [
  { tag: 'link', attrs: { rel: 'canonical', href: address }, injectTo: 'head' },
  { tag: 'meta', attrs: { property: 'og:url', content: address }, injectTo: 'head' },
];

/** For drafts. The 404 page always carries its own. */
const HIDE_FROM_SEARCH: HtmlTagDescriptor = { tag: 'meta', attrs: { name: 'robots', content: 'noindex' }, injectTo: 'head' };

/** `partialFolders` are searched in order, so a design can replace some shared parts and keep the rest. */
export function sitePages(root: string, practiceRecord = 'src/content/practice.json', partialFolders: readonly string[] = ['partials']): Plugin {
  const record = resolve(root, practiceRecord);
  const folders = partialFolders.map((folder) => resolve(root, folder));
  const now = new Date();
  const date = now.toISOString().slice(0, 10);
  const seen = new Set<string>();
  let draft = false;
  const practice = (): PracticeFacts & Record<string, unknown> => JSON.parse(readFileSync(record, 'utf8'));
  const partial = (name: string): string | undefined => {
    const file = folders.map((folder) => resolve(folder, `${name}.html`)).find((candidate) => existsSync(candidate));
    return file ? readFileSync(file, 'utf8') : undefined;
  };

  return {
    name: 'site-pages',
    configResolved(config) {
      const open = config.command === 'build' ? findGaps(practice()).length : 0;
      draft = open > 0;
      if (open) config.logger.warn(`Draft build: ${open} client facts or approvals still open. Run "npm run preflight" for the list.`);
    },
    configureServer(server) {
      server.watcher.add([...folders, record]);
      server.watcher.on('change', (file) => {
        if (folders.some((folder) => resolve(file).startsWith(folder)) || resolve(file) === record) server.ws.send({ type: 'full-reload' });
      });
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html, { path }) {
        const facts = practice();
        const { preview = false, samples = null } = facts;
        const address = preview ? null : pageAddress(path, facts.siteUrl);
        seen.add(path);
        // Links to a phone number take digits only. People read it with spaces.
        const phoneLink = typeof facts.phone === 'string' ? facts.phone.replace(/[^\d+]/g, '') : null;
        const scope = { practice: { ...facts, preview, samples, phoneLink }, build: { date, year: date.slice(0, 4) } };
        const tags = [...(address ? addressTags(address) : []), ...(draft && !path.endsWith('404.html') ? [HIDE_FROM_SEARCH] : [])];
        return { html: renderTemplate(html, { scope, partial }), tags };
      },
    },
    generateBundle() {
      const facts = practice();
      // These speak to machines, and samples are not for them.
      if (facts.preview) return;
      const emit = (fileName: string, source: string) => this.emitFile({ type: 'asset', fileName, source });
      if (facts.siteUrl) {
        emit('sitemap.xml', sitemap([...seen].sort(), facts.siteUrl, date));
        const rules = readFileSync(resolve(root, 'public/robots.txt'), 'utf8').trimEnd();
        emit('robots.txt', `${rules}\n\nSitemap: ${origin(facts.siteUrl)}/sitemap.xml\n`);
      }
      const contact = securityTxt(facts, now);
      if (contact) emit('.well-known/security.txt', contact);
    },
  };
}
