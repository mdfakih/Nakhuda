import { defineConfig, devices } from '@playwright/test';

/** Real graphics hardware, as visitors have. Without these flags headless Chrome draws WebGL on the processor. */
const GPU = ['--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])];

const SPEED = /speed\.spec/;

/**
 * The tests run against the production build with its real security headers.
 * Firefox and Safari's engine are extra downloads: `npx playwright install firefox webkit`, then ALL_BROWSERS=1.
 */
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 40_000,
  // Every page draws with the GPU. More than three at once would measure the queue, not the site.
  workers: 3,
  fullyParallel: true,
  retries: 0,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:4173', screenshot: 'only-on-failure' },
  webServer: [
    { command: 'npm run build && npm run preview', url: 'http://localhost:4173/robots.txt', reuseExistingServer: true, timeout: 60_000 },
    { command: 'node scripts/preview-complete.mjs', url: 'http://localhost:4174/robots.txt', reuseExistingServer: true, timeout: 60_000 },
  ],
  projects: [
    { name: 'desktop', testIgnore: SPEED, use: { ...devices['Desktop Chrome'], channel: 'chrome', viewport: { width: 1440, height: 810 }, launchOptions: { args: GPU } } },
    { name: 'phone', testIgnore: SPEED, use: { ...devices['Pixel 7'], channel: 'chrome', launchOptions: { args: GPU } } },
    // Measured last and alone, so that it times the site and not the other tests.
    { name: 'speed', testMatch: SPEED, dependencies: ['desktop', 'phone'], use: { ...devices['Desktop Chrome'], channel: 'chrome', viewport: { width: 1440, height: 810 }, launchOptions: { args: GPU } } },
    ...(process.env.ALL_BROWSERS
      ? [
          { name: 'firefox', testIgnore: SPEED, use: { ...devices['Desktop Firefox'], viewport: { width: 1440, height: 810 } } },
          { name: 'webkit', testIgnore: SPEED, use: { ...devices['Desktop Safari'], viewport: { width: 1440, height: 810 } } },
        ]
      : []),
  ],
});
