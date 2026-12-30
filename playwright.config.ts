import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:5173',
    viewport: { width: 1440, height: 900 },
    channel: 'chrome',
    headless: true,
    launchOptions: {
      // Use the real GPU through ANGLE (D3D11 on Windows). Chrome falls back to
      // software WebGL only on machines with no usable hardware GPU.
      args: ['--enable-webgl', '--ignore-gpu-blocklist', '--enable-gpu'],
    },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  webServer: process.env.E2E_MANAGED_SERVERS
    ? undefined
    : {
        command: 'npm run dev',
        url: 'http://localhost:5173',
        reuseExistingServer: true,
        timeout: 120_000,
      },
})
