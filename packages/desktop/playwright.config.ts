import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "src/_tests_",
  testMatch: "**/*.spec.ts",
  workers: 1,
  timeout: 900_000,
  expect: { timeout: 20_000 },
  reporter: [["list"]],
  globalSetup: "./src/_tests_/global-setup.ts",
  use: { actionTimeout: 20_000, navigationTimeout: 30_000, trace: "off" },
});
