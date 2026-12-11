import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    globalSetup: ['./test/global-setup.ts'],
    // One file at a time keeps memory use low on small machines.
    fileParallelism: false,
    testTimeout: 30_000,
    // The first run downloads a MongoDB binary.
    hookTimeout: 120_000,
    env: {
      NODE_ENV: 'test',
      SESSION_SECRET: 'test-session-secret-that-is-long-enough-123456',
      GOOGLE_CLIENT_ID: 'test-client-id.apps.googleusercontent.com',
      ADMIN_EMAILS: 'boss@example.com',
      RATE_LIMIT_DISABLED: 'true',
      CRON_SECRET: 'test-cron-secret',
      CLOUDINARY_CLOUD_NAME: '',
      CLOUDINARY_API_KEY: '',
      CLOUDINARY_API_SECRET: '',
      MONGO_URI: '',
    },
  },
});
