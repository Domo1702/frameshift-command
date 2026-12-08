import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests/ui',
  fullyParallel: false,
  use: {
    baseURL: 'http://127.0.0.1:1420',
    // Microsoft Edge on Windows (the WebView2 engine the app ships with); Playwright's bundled Chromium elsewhere,
    // including CI. PLAYWRIGHT_CHANNEL overrides either.
    channel:
      process.env.PLAYWRIGHT_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined),
    viewport: { width: 1440, height: 960 },
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run dev',
    env: { FRAMESHIFT_BROWSER_TEST: '1' },
    url: 'http://127.0.0.1:1420',
    reuseExistingServer: !process.env.CI,
  },
  reporter: 'list',
});
