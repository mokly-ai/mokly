import type { TestContext } from "node:test";

import type { Middleware } from "openapi-fetch";
import { useEffect } from "react";

import { api } from "../../api/client";
import { useViewerCatalogue } from "../../screens/viewer/viewer-catalogue";
import {
  liveScreenSandbox,
  liveScreensKey,
} from "../../viewer/live-screen-access";
import type { useViewerEntry } from "../../viewer/use-viewer-entry";

import { project } from "./stage-view-fixtures";

const origin = "https://s-session.catalogues.example";

export type Viewer = ReturnType<typeof useViewerEntry>;

/** A stage that shows the live screens of an entry as soon as it gets them. */
export function useInstalledScreens({ entry, liveScreens }: Viewer) {
  const sandbox = liveScreenSandbox(entry);
  const shown = sandbox && liveScreensKey(sandbox);
  useEffect(() => liveScreens.install(shown), [liveScreens, shown]);
}

/**
 * The session host of an entry's live screens. It answers the access checks
 * with these statuses, then with 200, and it holds the check that runs until
 * `release`. `useStage` runs the checks and never installs the live screens.
 */
export function sessionHost(t: TestContext, statuses: number[]) {
  let grants = 0;
  const first = Promise.withResolvers<void>();
  t.after(() => first.resolve());
  const http: Middleware = {
    onRequest({ schemaPath }) {
      if (!schemaPath.endsWith("/screen-grants")) return undefined;
      grants += 1;
      return Response.json({
        grant: "grant-" + String(grants),
        exchangeUrl: origin + "/_access",
        screensUrl: origin,
      });
    },
  };
  api.use(http);
  t.after(() => api.eject(http));
  const { fetch } = globalThis;
  t.mock.method(globalThis, "fetch", (async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input);
    if (url.origin !== origin) return fetch(input, init);
    if (init?.method === "POST") return new Response(null, { status: 204 });
    await first.promise;
    return new Response(null, { status: statuses.shift() ?? 200 });
  }) satisfies typeof fetch);
  return {
    /** How many access checks started. */
    checks: () => grants,
    /** Answer the check that waits, and each later one at once. */
    release: () => first.resolve(),
    useStage({ entry, liveScreens }: Viewer) {
      useViewerCatalogue(project, entry, false, liveScreens);
    },
  };
}
