import { defineConfig, devices } from '@playwright/test';
import { localSupabaseEnv } from './e2e/support/localSupabase';

/**
 * End-to-end tests run against the LOCAL Supabase stack (`npx supabase start`)
 * and a Vite dev server that is pointed at it. They never touch production.
 */
const sb = localSupabaseEnv();

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  globalSetup: './e2e/support/global-setup.ts',
  use: {
    baseURL: 'http://127.0.0.1:5173/invitation-platform/',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] }, testIgnore: /responsive\.spec\.ts/ },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testMatch: /responsive\.spec\.ts/ },
  ],
  webServer: {
    command: 'npx vite --port 5173 --strictPort',
    url: 'http://127.0.0.1:5173/invitation-platform/',
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
    env: {
      VITE_SUPABASE_URL: sb.API_URL,
      VITE_SUPABASE_ANON_KEY: sb.ANON_KEY,
    },
  },
});
