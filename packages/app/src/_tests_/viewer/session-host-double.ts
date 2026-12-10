import type { Page } from "@playwright/test";

import type { BuildStateV1 } from "@mokly/model";

import { liveProjectUrl } from "../../data/live-client";
import { apiOrigin, appOrigin, catalogueOrigin } from "../origins";

/*
 * The session host of one agent branch and the notices of its project, for
 * the browser specs. The suite's API runs no branch sandbox and no session
 * host, so the branch's live screens are the catalogue of a public
 * publication, which this double serves on the branch's own session host
 * with the credentialed answers of `catalogue-session-host.md`. It answers
 * serve's build state where a spec gives one, and otherwise 404, as a serve
 * without the route does. It also keeps the project's live socket open, so a
 * spec can send the notice that makes the app read the branch again.
 */

/** The answers that let the app's origin read the host with its cookie. */
const credentialed = {
  "access-control-allow-origin": appOrigin,
  "access-control-allow-credentials": "true",
  vary: "Origin",
};

export interface SessionHost {
  /** The session host's origin, on the catalogue domain. */
  origin: string;
  /** Send one notice of the project to the page, as the live channel does. */
  notice(kind: string, id: string): void;
  /** Answer serve's build state with `state` from now on. */
  buildState(state: BuildStateV1): void;
}

/**
 * Answer the branch's screen grants with a grant of the double's own host,
 * serve `catalogueUrl`'s files from that host, and keep the project's live
 * socket open. Call it after `routeAgent`, whose routes it takes over.
 */
export async function routeSessionHost(
  page: Page,
  input: { projectId: string; branchId: string; catalogueUrl: string },
): Promise<SessionHost> {
  const catalogue = new URL(catalogueOrigin);
  const origin = `${catalogue.protocol}//s-${input.branchId}.${catalogue.host}`;
  const grants = `/v1/projects/${input.projectId}/agent-branches/${input.branchId}/screen-grants`;
  await page.route(
    (url) => url.origin === apiOrigin && url.pathname === grants,
    (route) =>
      route.fulfill({
        status: 201,
        json: {
          grant: "grant",
          exchangeUrl: origin + "/_access",
          screensUrl: origin + "/",
        },
      }),
  );
  const files = new URL(input.catalogueUrl);
  let buildState: BuildStateV1 | undefined;
  await page.route(
    (url) => url.origin === origin,
    async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (request.method() === "OPTIONS") {
        return route.fulfill({
          status: 204,
          headers: {
            ...credentialed,
            "access-control-allow-methods": "GET, HEAD, POST",
            "access-control-allow-headers":
              "content-type, x-mokly-render-token",
          },
        });
      }
      if (url.pathname === "/_access")
        return route.fulfill({ status: 204, headers: credentialed });
      if (url.pathname === "/mokly-viewer/build.json" && buildState)
        return route.fulfill({ json: buildState, headers: credentialed });
      const answer = await route.fetch({
        url: new URL(url.pathname + url.search, files).href,
      });
      return route.fulfill({
        response: answer,
        headers: { ...answer.headers(), ...credentialed },
      });
    },
  );
  const sockets: { send(message: string): void }[] = [];
  let sequence = 0;
  await page.routeWebSocket(
    liveProjectUrl(apiOrigin, input.projectId).href,
    (socket) => {
      sockets.push(socket);
    },
  );
  return {
    origin,
    notice(kind, id) {
      sequence += 1;
      const message = JSON.stringify({ type: "notice", kind, id, sequence });
      for (const socket of sockets) socket.send(message);
    },
    buildState(state) {
      buildState = state;
    },
  };
}
