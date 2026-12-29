import { defineConfig, devices } from '@playwright/test';
import { localSupabaseEnv } from './e2e/support/localSupabase';

/**
 * End-to-end tests run against the LOCAL Supabase stack (`npx supabase start`)
 * and a Vite dev server that is pointed at it. They never touch production.
 */
const sb = localSupabaseEnv();
const env = { VITE_SUPABASE_URL: sb.API_URL, VITE_SUPABASE_ANON_KEY: sb.ANON_KEY };
const PROD_URL = 'http://127.0.0.1:4173/invitation-platform/';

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
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'] },
      testIgnore: [/responsive\.spec\.ts/, /\.prod\.spec\.ts/],
    },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testMatch: /responsive\.spec\.ts/ },
    // The real production bundle (vite build + vite preview, CSP meta active).
    {
      name: 'prod',
      use: { ...devices['Desktop Chrome'], baseURL: PROD_URL },
      testMatch: /\.prod\.spec\.ts/,
    },
  ],
  webServer: [
    {
      // --bypass-lock: allow a second local dev server (e.g. for screenshots) while tests run
      command: 'npx vite --port 5173 --strictPort --bypass-lock',
      url: 'http://127.0.0.1:5173/invitation-platform/',
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env,
    },
    {
      // Always a fresh build so the tests never run against a stale bundle.
      command:
        'npx vite build --outDir dist-e2e --emptyOutDir && npx vite preview --outDir dist-e2e --port 4173 --strictPort',
      url: PROD_URL,
      reuseExistingServer: false,
      timeout: 180_000,
      env,
    },
  ],
});
