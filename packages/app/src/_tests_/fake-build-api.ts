import { readFileSync } from "node:fs";

import { buildControlAddressPath, replaceApi } from "./api-server";
import { expect, test as base } from "./harness";

/**
 * Start the fake runner's API when the journey calls `fakeBuildApi`, and always
 * restore the ordinary API after a switch. A journey creates its project before
 * the switch: the ordinary API has no builds, so the project starts without the
 * setup build of its default branch, whose head would equal the branch the
 * journey publishes.
 */
export const test = base.extend<{ fakeBuildApi: () => Promise<void> }>({
  fakeBuildApi: async ({ admitted }, runTest) => {
    void admitted;
    let switched = false;
    let started = false;
    try {
      await runTest(async () => {
        switched = true;
        await replaceApi("fake-build");
        started = true;
      });
    } finally {
      if (switched) {
        try {
          if (started) await control("DELETE", "/publish");
        } finally {
          await replaceApi("ordinary");
        }
      }
    }
  },
});

/** Let the build upload after the browser has observed its running output. */
export async function releaseBuild(buildId: string): Promise<void> {
  await control("POST", `/publish/${encodeURIComponent(buildId)}`);
}

async function control(method: "DELETE" | "POST", path: string) {
  const origin = readFileSync(buildControlAddressPath, "utf8");
  const response = await fetch(origin + path, { method });
  expect(response.status, "the fake runner accepts the release").toBe(204);
}
