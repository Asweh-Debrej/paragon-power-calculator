import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;

export default defineConfig({
  testDir: 'e2e',
  timeout: 45_000,
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: `pnpm build && pnpm preview --port ${PORT}`,
    port: PORT,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
  projects: [
    {
      name: 'desktop-chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 768 } },
      grepInvert: /@mobile-only/,
    },
    {
      name: 'zoom-200',
      use: { ...devices['Desktop Chrome'], viewport: { width: 683, height: 384 } },
      grep: /@layout/,
    },
    {
      name: 'phone-chromium',
      use: { ...devices['Pixel 7'], viewport: { width: 375, height: 812 } },
      grep: /@mobile|@layout/,
    },
    {
      name: 'narrow-320',
      use: { ...devices['Desktop Chrome'], viewport: { width: 320, height: 640 }, hasTouch: true },
      grep: /@layout/,
    },
    // Safari enforces the deploy Content-Security-Policy on its own terms, so @deploy runs here too.
    { name: 'iphone-webkit', use: { ...devices['iPhone 13'] }, grep: /@mobile|@deploy/ },
  ],
});
