/**
 * A `test` whose `baseURL` serves an immutable static build of the Changes
 * section catalogue of `tests/helpers/changes_section_catalogue.ts`, built with its
 * Changes once per worker. The source repository is removed before requests
 * start, so the host serves only the copied output.
 */

import { ownBrowserCleanup } from "../../packages/viewer/tests/browser_cleanup.js";
import { runCaptured } from "../../scripts/verification/process.mjs";
import {
  changesSectionBase,
  createChangesSectionCatalogue,
} from "../helpers/changes_section_catalogue.js";
import { repositoryRoot } from "../helpers/fixture.js";
import {
  ISOLATED_CATALOGUE_SETUP_TIMEOUT_MS,
  timeFixturePhase,
} from "../helpers/fixture_timing.js";

import { test as browserTest } from "./browser_test.js";
import { copiedHost } from "./copied_host.js";

export {
  changesSectionPaths,
  tourSteps,
} from "../helpers/changes_section_catalogue.js";

type Copy = Awaited<ReturnType<typeof copiedHost>>;

/** Build the catalogue with its Changes, then serve only the copied output. */
function startChangesSectionHost(signal: AbortSignal): Promise<Copy> {
  return copiedHost(
    "changes-section-",
    async (source, output) => {
      await createChangesSectionCatalogue(source);
      await timeFixturePhase(
        "changes-section",
        "static-build",
        false,
        async () => {
          const result = await runCaptured(
            process.execPath,
            [
              `${repositoryRoot}/packages/mokly/bin/mokly.mjs`,
              "build",
              "--base",
              changesSectionBase,
              "--out",
              output,
              "--sidecars",
              "1",
              "--strict",
            ],
            { cwd: source, signal },
          );
          if (result.exitCode !== 0 || result.signal || result.interrupted)
            throw new Error(
              `Changes section fixture build failed: ${result.stderr}\n${result.stdout}`,
            );
        },
      );
    },
    signal,
  );
}

export const test = browserTest.extend<object, { changesSectionCopy: Copy }>({
  changesSectionCopy: [
    async ({ browserName }, use) => {
      void browserName;
      const copy = await startChangesSectionHost(
        AbortSignal.timeout(ISOLATED_CATALOGUE_SETUP_TIMEOUT_MS),
      );
      ownBrowserCleanup(copy.close);
      try {
        await use(copy);
      } finally {
        await copy.close();
      }
    },
    { scope: "worker", timeout: ISOLATED_CATALOGUE_SETUP_TIMEOUT_MS },
  ],
  baseURL: async ({ changesSectionCopy }, use) => {
    await use(changesSectionCopy.url);
  },
});
