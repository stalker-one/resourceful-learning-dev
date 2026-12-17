import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright configuration for e2e smoke tests.
 * Run with: npx playwright test
 */
export default defineConfig({
  testDir: './e2e',
  /* Maximum time one test can run */
  timeout: 60_000,
  /* Fail the build on CI if you accidentally left test.only in the source code */
  forbidOnly: !!process.env.CI,
  /* Retry on CI only */
  retries: process.env.CI ? 2 : 0,
  /* Reporter to use */
  reporter: process.env.CI ? 'github' : 'list',
  /* Shared settings for all the projects below */
  use: {
    /* Base URL - the client dev server or compose stack */
    baseURL: process.env.BASE_URL ?? 'http://localhost:5173',
    /* Collect trace when retrying the failed test */
    trace: 'on-first-retry',
    /* Take screenshot on failure */
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  /* Run your local dev server before starting the tests */
  webServer: process.env.CI
    ? undefined
    : {
        command: 'npm run dev',
        url: 'http://localhost:5173',
        reuseExistingServer: true,
        timeout: 120_000,
      },
});
