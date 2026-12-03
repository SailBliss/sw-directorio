import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/browser', fullyParallel: true, workers: 2,
  use: { baseURL: 'http://127.0.0.1:5177' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 } } },
    ...(process.env.SW_WEBKIT === '1' ? [{ name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 390, height: 844 } } }] : []),
  ],
  webServer: {
    command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 5177 --strictPort',
    url: 'http://127.0.0.1:5177',
    env: { VITE_SUPABASE_URL: 'http://127.0.0.1:55421', VITE_SUPABASE_PUBLISHABLE_KEY: 'playwright-fixture-key', VITE_TURNSTILE_SITE_KEY: 'fixture-site-key',
      VITE_SW_PRIVACY_URL: 'https://example.test/privacidad' },
    timeout: 120_000,
  },
});
