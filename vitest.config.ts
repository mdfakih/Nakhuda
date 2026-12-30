import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
    coverage: {
      provider: 'v8',
      include: ['src/forms/**/*.ts', 'src/lib/**/*.ts', 'src/motion/**/*.ts', 'src/theme/**/*.ts', 'build/**/*.ts', 'scripts/preflight.mjs', 'scripts/build-host.mjs', 'scripts/classic/{inks,estates,street}.mjs'],
      // These need a real page, a GPU or a worker. The Playwright tests drive them in a browser.
      exclude: ['src/gl/**', '**/worker.ts', 'src/theme/store.ts', 'src/motion/{stage,scenes,header,wordmark,drawings}.ts'],
      thresholds: { statements: 80, branches: 80, functions: 80, lines: 80 },
    },
  },
});
