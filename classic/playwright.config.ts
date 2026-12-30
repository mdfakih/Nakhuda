import { defineConfig, devices } from '@playwright/test';

/** Browser tests of the classic design, against the build that a host publishes, with its real security headers. */
export default defineConfig({
  testDir: '../tests/classic',
  outputDir: '../test-results/classic',
  timeout: 30_000,
  workers: 4,
  fullyParallel: true,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:4175', screenshot: 'only-on-failure' },
  webServer: { command: 'node scripts/classic/preview.mjs', cwd: '..', url: 'http://localhost:4175/robots.txt', reuseExistingServer: true, timeout: 60_000 },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel: 'chrome', viewport: { width: 1440, height: 810 } } },
    { name: 'phone', use: { ...devices['Pixel 7'], channel: 'chrome' } },
  ],
});
