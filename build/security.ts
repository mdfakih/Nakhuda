/**
 * The only place security headers are written. The build turns this file into _headers (Netlify, Cloudflare
 * Pages), .htaccess (Apache, most shared hosting) and vercel.json, and `vite preview` serves the same set,
 * so the tests run under the policy visitors get.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';
import { WORKER_POLICY } from '../src/lib/trusted.ts';

const YEAR = 31_536_000;
const MONTH = 2_592_000;
const DAY = 86_400;
const NOTE = 'Generated from build/security.ts. Edit that file, not this one.';

const CSP: Readonly<Record<string, string>> = {
  'default-src': "'none'",
  'script-src': "'self'",
  'style-src': "'self'",
  'img-src': "'self'",
  'font-src': "'self'",
  'connect-src': "'self'",
  'worker-src': "'self'",
  'manifest-src': "'self'",
  'base-uri': "'none'",
  'form-action': "'none'",
  'frame-ancestors': "'none'",
  'require-trusted-types-for': "'script'",
  'trusted-types': WORKER_POLICY,
  'upgrade-insecure-requests': '',
};

/** Powerful features, by the names Chrome recognises. The site uses none of them. */
const FEATURES_OFF = [
  'accelerometer', 'autoplay', 'bluetooth', 'camera', 'clipboard-read', 'compute-pressure', 'display-capture', 'encrypted-media',
  'fullscreen', 'gamepad', 'geolocation', 'gyroscope', 'hid', 'identity-credentials-get', 'idle-detection', 'local-fonts',
  'magnetometer', 'microphone', 'midi', 'otp-credentials', 'payment', 'picture-in-picture', 'publickey-credentials-create',
  'publickey-credentials-get', 'screen-wake-lock', 'serial', 'storage-access', 'sync-xhr', 'usb', 'window-management', 'xr-spatial-tracking',
];

export const contentSecurityPolicy = (): string =>
  Object.entries(CSP).map(([name, value]) => (value ? `${name} ${value}` : name)).join('; ');

/** Copying text stays allowed for this origin: the contact form has a "Copy message" button. */
export const permissionsPolicy = (): string => [...FEATURES_OFF.map((name) => `${name}=()`), 'clipboard-write=(self)'].join(', ');

export const securityHeaders: Readonly<Record<string, string>> = {
  'Content-Security-Policy': contentSecurityPolicy(),
  // Add "; includeSubDomains" once every subdomain of the client's domain is known to serve https.
  'Strict-Transport-Security': `max-age=${YEAR}`,
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': permissionsPolicy(),
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
};

const FOR_GOOD = `public, max-age=${YEAR}, immutable`;
const A_MONTH = `public, max-age=${MONTH}, stale-while-revalidate=${YEAR}`;
/** A corrected picture shows on the second visit at the latest, and nobody waits for it. */
const A_DAY = `public, max-age=${DAY}, stale-while-revalidate=${MONTH}`;

/** Only /assets has a content hash in each file name, so only it may be cached for good. */
export const cacheRules: readonly { readonly directory: string; readonly value: string }[] = [
  { directory: 'assets', value: FOR_GOOD },
  { directory: 'fonts', value: A_MONTH },
  { directory: 'drawings', value: A_DAY },
  { directory: 'brand', value: A_DAY },
];

export function toNetlifyHeaders(): string {
  const all = Object.entries(securityHeaders).map(([key, value]) => `  ${key}: ${value}`);
  const caches = cacheRules.flatMap(({ directory, value }) => ['', `/${directory}/*`, `  Cache-Control: ${value}`]);
  return [`# ${NOTE}`, '/*', ...all, ...caches, ''].join('\n');
}

export function toHtaccess(): string {
  const all = Object.entries(securityHeaders).map(([key, value]) => `  Header always set ${key} "${value}"`);
  // LiteSpeed, common on shared hosting, reads this file too but may ignore <If>, so each folder sets a flag instead.
  const flag = (directory: string): string => `CACHE_${directory.toUpperCase()}`;
  const flags = cacheRules.map(({ directory }) => `  SetEnvIf Request_URI "^/${directory}/" ${flag(directory)}`);
  const caches = cacheRules.map(({ directory, value }) => `  Header set Cache-Control "${value}" env=${flag(directory)}`);
  return [
    `# ${NOTE}`,
    'Options -Indexes',
    'ErrorDocument 404 /404.html',
    'AddType application/manifest+json .webmanifest',
    'AddType application/octet-stream .bin',
    // Servers that are older than the format do not know its type.
    'AddType image/avif .avif',
    '',
    '<IfModule mod_rewrite.c>',
    '  RewriteEngine On',
    '  RewriteCond %{HTTPS} !=on',
    '  RewriteCond %{HTTP:X-Forwarded-Proto} !=https',
    '  RewriteRule !^\\.well-known/ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]',
    '</IfModule>',
    '',
    '<IfModule mod_setenvif.c>',
    ...flags,
    '</IfModule>',
    '',
    '<IfModule mod_headers.c>',
    ...all,
    '  <FilesMatch "\\.html$|^(boot|theme)\\.js$">',
    '    Header set Cache-Control "no-cache"',
    '  </FilesMatch>',
    ...caches,
    '</IfModule>',
    '',
    '<IfModule mod_deflate.c>',
    '  AddOutputFilterByType DEFLATE text/html text/css text/plain text/javascript application/javascript',
    '  AddOutputFilterByType DEFLATE application/json application/manifest+json application/xml image/svg+xml',
    '</IfModule>',
    '',
  ].join('\n');
}

interface VercelRule {
  readonly source: string;
  readonly headers: readonly { readonly key: string; readonly value: string }[];
}

interface VercelConfig {
  readonly $schema: string;
  readonly installCommand: string;
  readonly buildCommand: string;
  readonly outputDirectory: string;
  readonly trailingSlash: boolean;
  readonly headers: readonly VercelRule[];
}

/** The host does not run a plain build: that would publish a draft without saying so. See scripts/build-host.mjs and netlify.toml. */
export function toVercelConfig(): VercelConfig {
  return {
    $schema: 'https://openapi.vercel.sh/vercel.json',
    installCommand: 'npm ci',
    buildCommand: 'npm run build:host',
    outputDirectory: 'dist',
    trailingSlash: true,
    headers: [
      { source: '/(.*)', headers: Object.entries(securityHeaders).map(([key, value]) => ({ key, value })) },
      ...cacheRules.map(({ directory, value }) => ({ source: `/${directory}/(.*)`, headers: [{ key: 'Cache-Control', value }] })),
    ],
  };
}

/** Vercel reads its file from the project root before it builds, so that one is written there and committed. */
export function writeVercelConfig(root: string): void {
  const file = resolve(root, 'vercel.json');
  const text = `${JSON.stringify(toVercelConfig(), null, 2)}\n`;
  if (!existsSync(file) || readFileSync(file, 'utf8') !== text) writeFileSync(file, text);
}

/** True when an address such as /privacy/ or /404.html has a built page behind it. */
export function isPage(output: string, url: string): boolean {
  const { pathname } = new URL(url, 'http://localhost');
  const file = pathname.endsWith('/') ? `${pathname}index.html` : pathname;
  return file.endsWith('.html') && existsSync(resolve(output, `.${file}`));
}

export function securityHeadersPlugin(root: string): Plugin {
  return {
    name: 'security-headers',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: '_headers', source: toNetlifyHeaders() });
      this.emitFile({ type: 'asset', fileName: '.htaccess', source: toHtaccess() });
      writeVercelConfig(root);
    },
    configurePreviewServer(server) {
      server.middlewares.use((_request, response, next) => {
        for (const [key, value] of Object.entries(securityHeaders)) response.setHeader(key, value);
        next();
      });
      // Runs after the static files and before Vite's own page handler, so real pages are passed on.
      return () => {
        const output = resolve(root, server.config.build.outDir);
        server.middlewares.use((request, response, next) => {
          if (isPage(output, request.url ?? '/')) return next();
          const page = resolve(output, '404.html');
          response.statusCode = 404;
          response.setHeader('Content-Type', 'text/html; charset=utf-8');
          response.end(existsSync(page) ? readFileSync(page) : 'Not found');
        });
      };
    },
  };
}
