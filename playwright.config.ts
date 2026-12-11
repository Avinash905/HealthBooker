import { defineConfig, devices } from '@playwright/test';

const PORT = 5055;

export default defineConfig({
  testDir: 'e2e',
  // The tests share one seeded database and change it, so they run one after another.
  workers: 1,
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  timeout: 45_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    // Locally this reuses the installed Edge, so no browser download is needed. CI installs Chromium.
    channel: process.env.CI ? undefined : 'msedge',
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], channel: process.env.CI ? undefined : 'msedge' },
    },
  ],
  webServer: {
    // Builds the app, then serves it with a throwaway in-memory database that fills with demo data.
    command: 'npm run build && node server/dist/index.js',
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
    env: {
      PORT: String(PORT),
      SESSION_SECRET: 'e2e-secret-e2e-secret-e2e-secret-1234',
      RATE_LIMIT_DISABLED: 'true',
      MONGO_URI: '',
      GOOGLE_CLIENT_ID: '',
    },
  },
});
