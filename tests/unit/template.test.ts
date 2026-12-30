import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { build, createLogger } from 'vite';
import { afterAll, describe, expect, it } from 'vitest';
import { pageAddress, renderTemplate, securityTxt, sitemap, sitePages } from '../../build/template.ts';

const scope = {
  practice: { name: 'Nakhuda & Sons <Ltd>', email: null, phone: '+91 00000', hours: false, slug: '{{practice.phone}} $& $1' },
  build: { year: '2026' },
};
const render = (source: string, partials: Record<string, string> = {}) =>
  renderTemplate(source, { scope, partial: (name) => partials[name] });

describe('renderTemplate', () => {
  it('fills a value and escapes it for HTML', () => {
    expect(render('<p title="{{practice.name}}">{{ build.year }}</p>')).toBe('<p title="Nakhuda &amp; Sons &lt;Ltd&gt;">2026</p>');
  });

  it('prints values literally, even when they look like placeholders or replacement patterns', () => {
    expect(render('{{practice.slug}}')).toBe('{{practice.phone}} $&amp; $1');
  });

  it('refuses an unknown key and names it', () => {
    expect(() => render('{{practice.fax}}')).toThrow(/practice\.fax/);
  });

  it('refuses to print an empty fact outside a condition', () => {
    expect(() => render('Write to {{practice.email}}')).toThrow(/practice\.email.*@if/);
  });

  it('keeps an @if block only when the fact is present', () => {
    expect(render('a<!-- @if practice.phone -->{{practice.phone}}<!-- @endif -->b')).toBe('a+91 00000b');
    expect(render('a<!-- @if practice.email -->{{practice.email}}<!-- @endif -->b')).toBe('ab');
    expect(render('a<!-- @if practice.hours -->x<!-- @endif -->b')).toBe('ab');
  });

  it('keeps an @unless block only when the fact is missing', () => {
    expect(render('<!-- @unless practice.email -->soon<!-- @endif -->')).toBe('soon');
    expect(render('<!-- @unless practice.phone -->soon<!-- @endif -->')).toBe('');
  });

  it('handles nested conditions', () => {
    const source = '<!-- @if practice.phone -->1<!-- @if practice.email -->2<!-- @endif -->3<!-- @endif -->4';
    expect(render(source)).toBe('134');
    expect(render(source.replace('@if practice.phone', '@unless practice.phone'))).toBe('4');
  });

  it('refuses unbalanced conditions and unknown condition keys', () => {
    expect(() => render('<!-- @if practice.phone -->x')).toThrow(/@endif/);
    expect(() => render('x<!-- @endif -->')).toThrow(/@endif/);
    expect(() => render('<!-- @if practice.fax -->x<!-- @endif -->')).toThrow(/practice\.fax/);
  });

  it('includes partials and renders what is inside them', () => {
    const partials = { header: '<b>{{build.year}}</b><!-- @include mark -->', mark: '<i></i>' };
    expect(render('<!-- @include header -->!', partials)).toBe('<b>2026</b><i></i>!');
  });

  it('refuses a missing partial and an endless include', () => {
    expect(() => render('<!-- @include nope -->')).toThrow(/nope/);
    expect(() => render('<!-- @include a -->', { a: '<!-- @include b -->', b: '<!-- @include a -->' })).toThrow(/a.*b.*a/);
  });

  it('escapes for JSON inside a script, so structured data stays exact and cannot close the tag', () => {
    const tricky = { practice: { name: 'A & B "Works"', note: '</script><b>' } };
    const html = renderTemplate('<script type="application/ld+json">{"n":"{{practice.name}}","x":"{{practice.note}}"}</script><p>{{practice.name}}</p>', { scope: tricky, partial: () => undefined });
    const json = /ld\+json">(.*?)<\/script>/.exec(html)?.[1] ?? '';
    expect(JSON.parse(json)).toEqual({ n: tricky.practice.name, x: tricky.practice.note });
    expect(html.endsWith('<p>A &amp; B &quot;Works&quot;</p>')).toBe(true);
  });

  it('leaves ordinary comments alone', () => {
    expect(render('<!-- a note -->')).toBe('<!-- a note -->');
  });
});

describe('pageAddress', () => {
  it('turns a built file into a clean address', () => {
    expect(pageAddress('/index.html', 'https://example.in')).toBe('https://example.in/');
    expect(pageAddress('/privacy/index.html', 'https://example.in/')).toBe('https://example.in/privacy/');
  });

  it('gives no address without a site address, or to the 404 page', () => {
    expect(pageAddress('/index.html', null)).toBeNull();
    expect(pageAddress('/404.html', 'https://example.in')).toBeNull();
  });
});

describe('sitemap', () => {
  it('lists every page once, without the 404 page', () => {
    const xml = sitemap(['/index.html', '/privacy/index.html', '/404.html'], 'https://example.in', '2026-12-30');
    expect(xml.match(/<loc>[^<]+<\/loc>/g)).toEqual(['<loc>https://example.in/</loc>', '<loc>https://example.in/privacy/</loc>']);
    expect(xml).toContain('<lastmod>2026-12-30</lastmod>');
  });
});

describe('securityTxt', () => {
  const now = new Date('2026-12-30T00:00:00Z');

  it('needs both an email and a site address', () => {
    expect(securityTxt({ email: null, siteUrl: 'https://example.in' }, now)).toBeNull();
    expect(securityTxt({ email: 'a@example.in', siteUrl: null }, now)).toBeNull();
  });

  it('carries the fields RFC 9116 requires and expires within a year', () => {
    const text = securityTxt({ email: 'a@example.in', siteUrl: 'https://example.in' }, now) ?? '';
    expect(text).toContain('Contact: mailto:a@example.in');
    expect(text).toContain('Canonical: https://example.in/.well-known/security.txt');
    const expires = new Date(/Expires: (.+)/.exec(text)?.[1] ?? '');
    const days = (expires.getTime() - now.getTime()) / 86_400_000;
    expect(days).toBeGreaterThan(180);
    expect(days).toBeLessThan(366);
  });
});

describe('sitePages in a real build', () => {
  const root = mkdtempSync(join(tmpdir(), 'site-'));
  afterAll(() => rmSync(root, { recursive: true, force: true }));
  const write = (file: string, text: string) => {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  };
  const read = (file: string) => readFileSync(join(root, 'dist', file), 'utf8');
  const page = (body: string) => `<!doctype html><html lang="en"><head><title>x</title></head><body>${body}</body></html>`;
  write('index.html', page('<!-- @include header -->'));
  write('privacy/index.html', page('<!-- @if practice.email -->{{practice.email}}<!-- @endif --><!-- @if practice.phone --><a href="tel:{{practice.phoneLink}}">{{practice.phone}}</a><!-- @endif -->'));
  write('partials/header.html', '<b>{{practice.name}}</b>\n');
  write('public/robots.txt', 'User-agent: *\nAllow: /\n');

  const run = async (facts: Record<string, unknown>) => {
    write('src/content/practice.json', JSON.stringify({ name: 'Practice', email: null, phone: null, siteUrl: null, projects: [], ...facts }));
    const warnings: string[] = [];
    const logger = createLogger('silent');
    logger.warn = (message) => warnings.push(message);
    await build({
      root, configFile: false, logLevel: 'silent', customLogger: logger, plugins: [sitePages(root)],
      build: { emptyOutDir: true, rolldownOptions: { input: [join(root, 'index.html'), join(root, 'privacy/index.html')] } },
    });
    return warnings;
  };

  it('writes addresses, sitemap, robots and security.txt once the facts are there', async () => {
    await run({ email: 'a@example.in', siteUrl: 'https://example.in', phone: '+91 98765 43210' });
    expect(read('index.html')).toContain('<b>Practice</b>');
    expect(read('privacy/index.html')).toContain('<a href="tel:+919876543210">+91 98765 43210</a>');
    expect(read('privacy/index.html')).toContain('<link rel="canonical" href="https://example.in/privacy/">');
    expect(read('sitemap.xml')).toContain('<loc>https://example.in/</loc>');
    expect(read('robots.txt')).toContain('Sitemap: https://example.in/sitemap.xml');
    expect(read('.well-known/security.txt')).toContain('mailto:a@example.in');
  });

  it('leaves them out of a draft, and says in one line that facts are open', async () => {
    const warnings = await run({});
    expect(warnings.filter((line) => /Draft build: \d+ client facts/.test(line))).toHaveLength(1);
    expect(read('index.html')).not.toContain('canonical');
    expect(read('robots.txt')).not.toContain('Sitemap');
    for (const file of ['index.html', 'privacy/index.html']) expect(read(file), file).toContain('<meta name="robots" content="noindex">');
    for (const file of ['sitemap.xml', '.well-known/security.txt']) expect(existsSync(join(root, 'dist', file)), file).toBe(false);
  });

  it('keeps a preview out of search, and tells machines nothing that is made up', async () => {
    write('index.html', page('<!-- @if practice.preview -->Preview only<!-- @endif --><!-- @unless practice.preview -->Real<!-- @endif -->').replace('</head>', '<meta property="og:title" content="x"></head>'));
    await run({ email: 'sample@example.com', siteUrl: 'https://example.vercel.app', phone: '+91 00000 00000', preview: true });
    expect(read('index.html')).toContain('Preview only');
    expect(read('index.html')).toContain('<meta property="og:title" content="x">');
    for (const file of ['index.html', 'privacy/index.html']) {
      expect(read(file), file).toContain('<title>x</title>');
      expect(read(file), file).toContain('<meta name="robots" content="noindex">');
      expect(read(file), file).not.toContain('canonical');
    }
    expect(read('robots.txt')).not.toContain('Sitemap');
    for (const file of ['sitemap.xml', '.well-known/security.txt']) expect(existsSync(join(root, 'dist', file)), file).toBe(false);
    await run({});
    expect(read('index.html')).toContain('Real');
    expect(read('index.html')).toContain('<title>x</title>');
  });

  it('takes a partial from the first folder that has it', async () => {
    write('own/header.html', '<b>own header</b>');
    write('partials/form.html', '<b>shared form</b>');
    write('index.html', page('<!-- @include header --><!-- @include form -->'));
    await build({ root, configFile: false, logLevel: 'silent', plugins: [sitePages(root, undefined, ['own', 'partials'])], build: { emptyOutDir: true, rolldownOptions: { input: join(root, 'index.html') } } });
    expect(read('index.html')).toContain('<b>own header</b><b>shared form</b>');
  });

  it('stops on a page that names an unknown fact', async () => {
    write('privacy/index.html', page('{{practice.fax}}'));
    await expect(run({})).rejects.toThrow(/practice\.fax/);
  });
});
