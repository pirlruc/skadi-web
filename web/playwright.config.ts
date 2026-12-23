import { defineConfig, devices } from "@playwright/test";

/** The browser tests. `scripts/e2e.sh` starts the stack that they need. */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 2,
  timeout: 120_000,
  forbidOnly: true,
  reporter: [["list"]],
  use: {
    baseURL: process.env.WEB_URL ?? "http://127.0.0.1:5183",
    locale: "pt-PT",
    timezoneId: "Europe/Lisbon",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    // The test of the pages sets its own widths.
    { name: "mobile", testIgnore: /pages\.spec\.ts/, use: { ...devices["Pixel 7"] } },
  ],
});
