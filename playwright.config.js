import fs from 'node:fs';
import { chromium, defineConfig } from '@playwright/test';

function resolveChromiumChannel() {
  if (process.env.PLAYWRIGHT_CHANNEL) {
    return process.env.PLAYWRIGHT_CHANNEL;
  }
  try {
    if (fs.existsSync(chromium.executablePath())) {
      return undefined; // Use Playwright's bundled Chromium when installed
    }
  } catch {
    // Fall back to system Chrome when bundled Playwright browsers have not been downloaded
  }
  return 'chrome';
}

export default defineConfig({
  testDir: './tests/e2e',
  outputDir: './test-results/artifacts',
  timeout: 45000,
  expect: {
    timeout: 10000,
  },
  fullyParallel: false,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:4173',
    channel: resolveChromiumChannel(),
    trace: 'off',
    headless: true,
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: false,
    timeout: 60000,
  },
});
