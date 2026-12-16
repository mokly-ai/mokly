import type { TestContext } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { act, render } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";
import { createElement } from "react";

import { api, setCsrfToken } from "../../../api/client";
import type { User } from "../../../api/types";
import type { AgentChoice } from "../../../data/agent-models";
import { ConfigurationProvider } from "../../../data/configuration-provider";
import { ResourceInvalidationProvider } from "../../../data/resource-invalidation";
import { apiFailure } from "../../api-responses";
import { answerConfiguration, configuration } from "../../data/agent-fixtures";
import { modelList } from "../../viewer/agent/model-fixture";
import { reduceMotion } from "../../viewer/agent/own-session";

/**
 * The member's own Agents pane in a DOM, on a deployment that runs branch
 * sandboxes, through the real API client: the logins, the model list and
 * the favourites each answer as the test says, and each save of the
 * favourites is recorded with its body.
 */

/** The number of the newest member that `member` gave. */
let members = 0;

/**
 * A new signed-in member. The saves of the favourites belong to each member
 * for the life of the app, so each test draws the pane for a member of its
 * own, unless it opens the pane again for the same member.
 */
export function member(): User {
  members += 1;
  return {
    id: "01994f10-0000-7000-8000-" + String(members).padStart(12, "0"),
    name: "Cal",
    email: "cal@example.com",
    githubConnected: false,
    githubTokenUsable: false,
  };
}

/** An answer of a route: a body, a failure, or a wait that the test ends. */
export type Answer = () => Response | Promise<Response>;

/** A failure of a route, for one reason. */
export function failed(
  reason: "unavailable" | "operation-unavailable",
): Response {
  const { status, body } = apiFailure(reason);
  return new Response(body, {
    status,
    headers: { "content-type": "application/json" },
  });
}

/** A read that waits until the test ends it with its answer. */
export function held(): { answer: Answer; end: (response: Response) => void } {
  let end: (response: Response) => void = () => undefined;
  const waiting = new Promise<Response>((resolve) => (end = resolve));
  return { answer: () => waiting, end: (response) => end(response) };
}

export interface PaneRoutes {
  logins?: Answer;
  models?: Answer;
  favourites?: Answer;
  /** Each save, which answers the list that it sent, unless it says otherwise. */
  save?: (body: unknown) => Response | Promise<Response>;
}

/**
 * Answer the pane's routes, and record each read and each saved list. The
 * window asks for reduced motion, so a busy control's spinner stands still.
 */
export function paneRoutes(t: TestContext, routes: PaneRoutes) {
  reduceMotion(t);
  const reads: string[] = [];
  const saves: unknown[] = [];
  answerConfiguration(t, configuration());
  const mock: Middleware = {
    async onRequest({ request, schemaPath }) {
      if (
        schemaPath === "/v1/account/agent-favourites" &&
        request.method === "PUT"
      ) {
        const body: unknown = await request.clone().json();
        saves.push(body);
        return routes.save?.(body) ?? Response.json(body);
      }
      reads.push(schemaPath);
      switch (schemaPath) {
        case "/v1/account/agent-logins":
          return (
            routes.logins ??
            (() => Response.json({ items: [], nextCursor: null }))
          )();
        case "/v1/agent-models":
          return (routes.models ?? (() => Response.json(modelList)))();
        case "/v1/account/agent-favourites":
          return (
            routes.favourites ?? (() => Response.json({ favourites: [] }))
          )();
        default:
          throw new Error(`[app/tests] the pane sent ${schemaPath}`);
      }
    },
  };
  api.use(mock);
  setCsrfToken("test-token");
  t.after(() => {
    api.eject(mock);
    setCsrfToken("");
  });
  return { reads, saves };
}

/** The favourites route's answer of a list. */
export function favouritesAnswer(favourites: AgentChoice[]): Answer {
  return () => Response.json({ favourites });
}

/**
 * Draw the member's own pane, a new member's unless the test names one, and
 * let its first reads answer. Answer what closes the pane.
 */
export async function drawPane(user: User = member()): Promise<() => void> {
  const { AgentsPane } = await import("../../../settings/panes/agents-pane");
  const { unmount } = render(
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(ResourceInvalidationProvider, {
        children: createElement(ConfigurationProvider, {
          children: createElement(AgentsPane, { user }),
        }),
      }),
    }),
  );
  await settle();
  return unmount;
}

/** Let the reads and the writes that a change started answer. */
export async function settle(change: () => void = () => undefined) {
  await act(async () => {
    change();
    for (let turn = 0; turn < 6; turn += 1)
      await new Promise((resolve) => setImmediate(resolve));
  });
}
