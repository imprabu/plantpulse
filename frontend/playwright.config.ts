import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:5173";
const apiHealth = process.env.PLAYWRIGHT_API_HEALTH ?? "http://127.0.0.1:3000/actuator/health";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] }, testIgnore: /session-expired\.spec\.ts/ },
    // Signs in for real, which revokes the shared owner JWT; must run after every other spec.
    {
      name: "session-expiry",
      use: { ...devices["Desktop Chrome"] },
      testMatch: /session-expired\.spec\.ts/,
      dependencies: ["chromium"],
      fullyParallel: false,
    },
  ],
  webServer: {
    command: "npm run dev",
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
  globalSetup: "./e2e/global-setup.ts",
  metadata: { apiHealth },
});
