import { defineConfig } from "@playwright/test";

import browser from "./playwright.config.js";

/** Portable demo journeys run unchanged against static HTTP and file URLs. */
export default defineConfig({
  ...browser,
  testMatch: [
    "component_fragments",
    "example_links",
    "example_portable",
    "phone_chrome",
  ].map((name) => `${name}.spec.ts`),
  reporter: [["list"], ["./scripts/verification/static-delivery-reporter.ts"]],
});
