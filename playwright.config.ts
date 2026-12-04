// Critical journeys and WCAG 2.1 AA checks in three real browsers (LLD §14): the production build of the standalone page, served
// by `rsbuild preview`, under the image's Content-Security-Policy (taken from nginx/document-headers.conf by the specs), with
// the Definition Service answered by the same fake the screen tests use (test/browser/support.ts). `npm run test:browser`
// builds first.
import { defineConfig, devices } from '@playwright/test'

const CI = !!process.env.CI
const PORT = 5015

export default defineConfig({
  testDir: 'test/browser',
  outputDir: 'test-results',
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: CI ? [['list'], ['html', { outputFolder: 'playwright-report', open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    actionTimeout: 10_000,
    navigationTimeout: 20_000,
    trace: CI ? 'on-first-retry' : 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  webServer: {
    command: `npx rsbuild preview --port ${PORT}`,
    url: `http://localhost:${PORT}/config/runtime.json`,
    reuseExistingServer: !CI,
    timeout: 60_000,
  },
})
