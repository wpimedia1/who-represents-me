import { defineConfig } from '@playwright/test';

const remote = process.env.BASE_URL;
export default defineConfig({
  testDir: './tests/browser',
  outputDir: './output/browser',
  timeout: 30000,
  workers: 2,
  retries: 0,
  globalSetup: './tests/browser/global-setup.mjs',
  reporter: [['list'], ['json', { outputFile: 'output/browser-results.json' }]],
  use: { baseURL: remote || 'http://127.0.0.1:8790', trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [1440, 768, 390, 320].map(width => ({ name: `chromium-${width}`, use: { browserName: 'chromium', viewport: { width, height: width < 700 ? 640 : 900 } } })),
});
