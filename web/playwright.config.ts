import { defineConfig, devices } from "@playwright/test";
import { webUrl } from "./e2e/stack.ts";

export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/global-setup.ts",
  // The tests share one stack, and only the first user can accept the bootstrap invitation. That
  // also rules out retries, which would start with that user already registered.
  workers: 1,
  retries: 0,
  forbidOnly: process.env.CI !== undefined,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI === undefined ? "list" : [["list"], ["github"]],
  use: {
    ...devices["Desktop Chrome"],
    baseURL: webUrl,
    locale: "en-GB",
    timezoneId: "Europe/Stockholm",
    trace: "retain-on-failure",
  },
});
