import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  workers: 4,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:8771',
    channel: 'chrome',
    timezoneId: 'Pacific/Auckland',
  },
  webServer: {
    command: 'python3 -m http.server 8771 --bind 127.0.0.1',
    port: 8771,
    reuseExistingServer: true,
  },
});
