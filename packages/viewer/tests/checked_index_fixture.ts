/**
 * An index that an embedded viewer loads from a URL, so the viewer checks
 * its deployment before a screen loads a family file that arrived with
 * another entry.
 */

import type { TestContext } from "node:test";

import { ORIGIN } from "./canvas_frame_fixture.js";

/** The Empty variant of the home screen, in the home screen's family file. */
export const EMPTY = "product/browse/home/empty";

/** The address of the index of a viewer that checks its deployment. */
export const INDEX_URL = `${ORIGIN}/mokly-viewer/index.json`;

/** The deployment of the index that a checked viewer loads. */
export const INSTALLED_DEPLOYMENT = "a".repeat(64);

/**
 * Serve `index` at `INDEX_URL` with the installed deployment, and hold each
 * read of the deployment file until the test answers it with an id.
 */
export function checkedIndex(
  t: TestContext,
  index: object,
): ((deploymentId: string) => void)[] {
  const json = (value: unknown) =>
    new Response(JSON.stringify(value), {
      headers: { "content-type": "application/json" },
    });
  const served = { ...index, deploymentId: INSTALLED_DEPLOYMENT };
  const checks: ((deploymentId: string) => void)[] = [];
  t.mock.method(globalThis, "fetch", async (input: URL | string) => {
    const url = String(input);
    if (url === INDEX_URL) return json(served);
    if (url.endsWith("/mokly-viewer/deployment.json"))
      return new Promise<Response>((resolve) =>
        checks.push((deploymentId) =>
          resolve(json({ schemaVersion: 1, deploymentId })),
        ),
      );
    return new Response(null, { status: 404 });
  });
  return checks;
}
