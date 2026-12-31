import "./src/_tests_/clear-git-environment.mjs";

import { defineConfig } from "@playwright/test";

import disk from "./playwright.config";
import { mockupsOrigin } from "./src/_tests_/origins";

export default defineConfig({
  ...disk,
  // The one worker runs the files in name order. `served-state.spec.ts` stays
  // last, because it waits until Serve has rendered every view in the
  // background, and the other tests use that time.
  testMatch: [
    "**/product-serve.spec.ts",
    "**/serve.spec.ts",
    "**/served-state.spec.ts",
  ],
  outputDir: "../../.context/mockups-playwright-serve",
  globalTeardown: "./src/_tests_/serve-teardown.ts",
  workers: 1,
  use: {
    ...disk.use,
    // The DOM snapshots of a trace about double the time of the longest flow
    // test, so a CI run records its traces without them.
    trace: { mode: "retain-on-failure", snapshots: !process.env.CI },
  },
  // Serve can render a document on its first request, so a wait can include
  // that render.
  expect: { timeout: 10_000 },
  webServer: {
    command: "npm run mockups:serve:test",
    url: mockupsOrigin,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
