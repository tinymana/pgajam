import { defineConfig, devices } from "@playwright/test";

/**
 * Runs the built app in three different JavaScript engines:
 * V8 (Chromium), SpiderMonkey (Firefox) and JavaScriptCore (WebKit).
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  forbidOnly: !!process.env["CI"],
  reporter: process.env["CI"] ? [["github"], ["list"]] : "list",
  use: { baseURL: "http://localhost:4173" },
  webServer: {
    command: "pnpm build && pnpm preview",
    url: "http://localhost:4173",
    reuseExistingServer: !process.env["CI"],
    timeout: 120_000,
  },
  projects: [
    { name: "chromium", testIgnore: /devices\.spec/, use: { ...devices["Desktop Chrome"] } },
    {
      name: "firefox",
      testIgnore: /devices\.spec/,
      use: {
        ...devices["Desktop Firefox"],
        // Headless Firefox on GPU-less CI machines refuses WebGL unless told to use software rendering.
        launchOptions: { firefoxUserPrefs: { "webgl.force-enabled": true, "webgl.disabled": false } },
      },
    },
    { name: "webkit", testIgnore: /devices\.spec/, use: { ...devices["Desktop Safari"] } },
    // Phones, old and new: Android sizes in Chromium, iPhones in WebKit (see e2e/devices.spec.ts).
    { name: "phones-android", testMatch: /devices\.spec/, use: { browserName: "chromium" } },
    { name: "phones-ios", testMatch: /devices\.spec/, use: { browserName: "webkit" } },
  ],
});
