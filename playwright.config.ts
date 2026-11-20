import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests on port 3100 (CLAUDE.md section 6).
 *
 * `reuseExistingServer` is OFF unless E2E_REUSE_SERVER=1. Another project on
 * this machine also serves on 3100, and reusing whatever happens to be
 * listening would run these tests against the wrong application and report
 * nonsense. With reuse off, Playwright fails fast if the port is taken; set
 * E2E_PORT to pick a free one.
 *
 * The first assertion in every spec also checks the school's name in the page
 * title, as a second guard against testing the wrong server.
 */

const PORT = Number(process.env.E2E_PORT ?? 3100);
const BASE_URL = process.env.E2E_BASE_URL ?? `http://localhost:${PORT}`;

export default defineConfig({
  testDir: './tests/e2e',
  globalSetup: './tests/e2e/global-setup.ts',
  workers: 1,
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [['list']],
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'desktop-chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
        // PW_CHANNEL=chrome uses the installed Google Chrome instead of
        // downloading Playwright's Chromium (`pnpm test:e2e:install`).
        ...(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {}),
      },
    },
  ],
  webServer: {
    command: `pnpm exec next dev --port ${PORT}`,
    url: BASE_URL,
    reuseExistingServer: process.env.E2E_REUSE_SERVER === '1',
    timeout: 240_000,
    env: { APP_URL: BASE_URL },
  },
});
