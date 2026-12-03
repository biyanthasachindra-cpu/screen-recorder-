import { defineConfig, devices } from '@playwright/test';

/**
 * FrameCast Studio Web — end-to-end tests.
 *
 * Prereqs (run once, needs network):
 *   npx playwright install --with-deps chromium
 * Run:
 *   npm run test:e2e            # against the dev server (auto-started below)
 *   npm run test:e2e -- --grep @whisper   # first-run Whisper model download E2E (opt-in, big download)
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4173',
    trace: 'retain-on-failure',
    permissions: ['camera', 'microphone'],
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npm run dev',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
