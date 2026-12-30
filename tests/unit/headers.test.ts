import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, preview, type InlineConfig } from 'vite';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { cacheRules, contentSecurityPolicy, isPage, permissionsPolicy, securityHeaders, securityHeadersPlugin, toHtaccess, toNetlifyHeaders, toVercelConfig } from '../../build/security.ts';
import { WORKER_POLICY } from '../../src/lib/trusted.ts';

const directives = new Map(
  contentSecurityPolicy()
    .split('; ')
    .map((part) => {
      const [name = '', ...values] = part.split(' ');
      return [name, values.join(' ')] as const;
    }),
);

describe('content security policy', () => {
  it('starts from nothing and opens only this origin', () => {
    expect(directives.get('default-src')).toBe("'none'");
    for (const name of ['script-src', 'style-src', 'img-src', 'font-src', 'connect-src', 'worker-src', 'manifest-src']) {
      expect(directives.get(name), name).toBe("'self'");
    }
    for (const name of ['base-uri', 'form-action', 'frame-ancestors']) expect(directives.get(name), name).toBe("'none'");
    expect(directives.has('upgrade-insecure-requests')).toBe(true);
  });

  it('never allows inline code, eval or a wildcard', () => {
    expect(contentSecurityPolicy()).not.toMatch(/unsafe-|\*|https?:/);
  });

  it('demands trusted types and allows one policy, the one the worker helper creates', () => {
    expect(directives.get('require-trusted-types-for')).toBe("'script'");
    expect(directives.get('trusted-types')).toBe(WORKER_POLICY);
  });
});

describe('permissions policy', () => {
  it('turns every feature off except copying text, which the contact form needs', () => {
    const open = permissionsPolicy().split(', ').filter((rule) => !rule.endsWith('=()'));
    expect(open).toEqual(['clipboard-write=(self)']);
    expect(permissionsPolicy()).toContain('camera=()');
    expect(permissionsPolicy()).toContain('geolocation=()');
  });
});

describe('header files for hosts', () => {
  const names = Object.keys(securityHeaders);

  it('covers the full set', () => {
    expect(names).toEqual(
      expect.arrayContaining([
        'Content-Security-Policy', 'Strict-Transport-Security', 'X-Content-Type-Options', 'Referrer-Policy',
        'Permissions-Policy', 'Cross-Origin-Opener-Policy', 'Cross-Origin-Resource-Policy', 'Cross-Origin-Embedder-Policy',
      ]),
    );
  });

  it('says the same thing in all three formats', () => {
    const netlify = toNetlifyHeaders();
    const apache = toHtaccess();
    const vercel = toVercelConfig().headers.find((rule) => rule.source === '/(.*)')?.headers ?? [];
    for (const [key, value] of Object.entries(securityHeaders)) {
      expect(netlify, key).toContain(`  ${key}: ${value}`);
      expect(apache, key).toContain(`Header always set ${key} "${value}"`);
      expect(vercel).toContainEqual({ key, value });
    }
  });

  it('contains no double quote that would break the Apache file', () => {
    for (const value of Object.values(securityHeaders)) expect(value).not.toContain('"');
  });

  it('caches hashed files for good, and never marks an unhashed file immutable', () => {
    const immutable = cacheRules.filter((rule) => rule.value.includes('immutable')).map((rule) => rule.directory);
    expect(immutable).toEqual(['assets']);
    expect(cacheRules.map((rule) => rule.directory)).toEqual(expect.arrayContaining(['fonts', 'drawings']));
    for (const { directory, value } of cacheRules) {
      expect(toNetlifyHeaders()).toContain(`/${directory}/*\n  Cache-Control: ${value}`);
      expect(toVercelConfig().headers).toContainEqual({ source: `/${directory}/(.*)`, headers: [{ key: 'Cache-Control', value }] });
    }
  });

  it('has browsers ask for the pages and their first script again on every visit, because one names files of the other', () => {
    expect(toHtaccess()).toMatch(/<FilesMatch "\\\.html\$\|\^\(boot\|theme\)\\\.js\$">\n    Header set Cache-Control "no-cache"/);
  });

  it('shows a corrected drawing within two visits', () => {
    for (const directory of ['drawings', 'brand']) {
      const age = Number(/max-age=(\d+)/.exec(cacheRules.find((rule) => rule.directory === directory)?.value ?? '')?.[1]);
      expect(age).toBeLessThanOrEqual(86_400);
    }
  });

  it('ties each Apache cache rule to its own folder without <If>, which LiteSpeed hosts may ignore', () => {
    const apache = toHtaccess();
    expect(apache).not.toContain('<If ');
    for (const { directory, value } of cacheRules) {
      const flag = `CACHE_${directory.toUpperCase()}`;
      expect(apache).toContain(`SetEnvIf Request_URI "^/${directory}/" ${flag}`);
      expect(apache).toContain(`Header set Cache-Control "${value}" env=${flag}`);
    }
  });

  it('tells Apache the types it may not know', () => {
    for (const type of ['application/manifest+json .webmanifest', 'application/octet-stream .bin', 'image/avif .avif']) {
      expect(toHtaccess()).toContain(`AddType ${type}`);
    }
  });

  it('leaves /.well-known out of the https redirect, so certificates can renew', () => {
    expect(toHtaccess()).toContain('RewriteRule !^\\.well-known/ https://');
  });

  it('makes hosts run the command that marks a preview as one, and guards the live site', () => {
    expect(toVercelConfig()).toMatchObject({ installCommand: 'npm ci', buildCommand: 'npm run build:host', outputDirectory: 'dist' });
    const netlify = readFileSync('netlify.toml', 'utf8');
    expect(netlify).toContain('command = "npm run build:host"');
    expect(netlify).toContain('publish = "dist"');
  });

  it('keeps the committed vercel.json in step with the source', () => {
    expect(JSON.parse(readFileSync('vercel.json', 'utf8'))).toEqual(toVercelConfig());
  });
});

describe('isPage', () => {
  const output = mkdtempSync(join(tmpdir(), 'pages-'));
  mkdirSync(join(output, 'privacy'));
  for (const file of ['index.html', '404.html', 'privacy/index.html']) writeFileSync(join(output, file), '');
  afterAll(() => rmSync(output, { recursive: true, force: true }));

  it('knows a built page from a wrong address', () => {
    for (const url of ['/', '/?raw=1', '/privacy/', '/404.html']) expect(isPage(output, url), url).toBe(true);
    for (const url of ['/nope', '/nope/', '/assets/', '/../secret.html']) expect(isPage(output, url), url).toBe(false);
  });
});

describe('securityHeadersPlugin', () => {
  const root = mkdtempSync(join(tmpdir(), 'headers-'));
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  it('writes the host files and serves the same policy in preview, on real pages and on the 404 page', async () => {
    for (const file of ['index', '404']) writeFileSync(join(root, `${file}.html`), `<!doctype html><title>${file}</title>`);
    const shared: InlineConfig = { root, configFile: false, appType: 'mpa', logLevel: 'silent', plugins: [securityHeadersPlugin(root)] };
    await build({ ...shared, build: { rolldownOptions: { input: [join(root, 'index.html'), join(root, '404.html')] } } });
    expect(readFileSync(join(root, 'dist/_headers'), 'utf8')).toBe(toNetlifyHeaders());
    expect(readFileSync(join(root, 'dist/.htaccess'), 'utf8')).toBe(toHtaccess());
    expect(JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf8'))).toEqual(toVercelConfig());

    const server = await preview({ ...shared, preview: { port: 4797, strictPort: false } });
    const address = server.resolvedUrls?.local[0] ?? '';
    const [home, missing] = await Promise.all([fetch(address), fetch(`${address}nope`)]);
    expect([home.status, missing.status]).toEqual([200, 404]);
    expect(await home.text()).toContain('<title>index</title>');
    expect(await missing.text()).toContain('<title>404</title>');
    for (const [key, value] of Object.entries(securityHeaders)) {
      expect(home.headers.get(key), key).toBe(value);
      expect(missing.headers.get(key), key).toBe(value);
    }
    await server.close();
  });
});

describe('trustedWorkerUrl', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });
  const load = async () => (await import('../../src/lib/trusted.ts')).trustedWorkerUrl;

  it('accepts a worker from this origin and refuses any other', async () => {
    vi.stubGlobal('location', { href: 'https://example.in/', origin: 'https://example.in' });
    const trusted = await load();
    expect(trusted('/assets/forms.js')).toBe('https://example.in/assets/forms.js');
    expect(() => trusted('https://evil.example/x.js')).toThrow(/another origin/);
    expect(() => trusted('data:text/javascript,1')).toThrow(/another origin/);
  });

  it('creates its policy once and passes every address through it', async () => {
    vi.stubGlobal('location', { href: 'https://example.in/', origin: 'https://example.in' });
    const createPolicy = vi.fn((_name: string, rules: { createScriptURL(url: string): string }) => rules);
    vi.stubGlobal('trustedTypes', { createPolicy });
    const trusted = await load();
    trusted('/assets/a.js');
    trusted('/assets/b.js');
    expect(createPolicy).toHaveBeenCalledTimes(1);
    expect(createPolicy.mock.calls[0]?.[0]).toBe(WORKER_POLICY);
    expect(() => trusted('https://evil.example/x.js')).toThrow(/another origin/);
  });
});
