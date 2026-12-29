import { defineConfig, devices } from '@playwright/test';

/**
 * LIVE smoke test against the deployed GitHub Pages site. Read-only: it never
 * signs in or writes data. Run: npx playwright test -c playwright.live.config.ts
 * Optional: LIVE_SLUG=<published public invitation slug>.
 */
export default defineConfig({
  testDir: './e2e-live',
  workers: 1,
  retries: 1,
  reporter: [['list']],
  use: {
    baseURL: process.env.LIVE_URL ?? 'https://myspecialdayinvitation.github.io/invitation-platform/',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'live-desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'live-mobile', use: { ...devices['Pixel 7'] } },
  ],
});
