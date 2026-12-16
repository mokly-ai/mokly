import type { TestContext } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { render } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";
import { createElement } from "react";

import { api, setCsrfToken } from "../../../api/client";
import { apiFailure } from "../../api-responses";
import { readModels } from "../agent/model-fixture";
import { building } from "../stage-view-fixtures";

/**
 * The New branch dialog in a DOM, with its own state and its one write, and
 * the API's answers: the proposed name, one page of start branches, and each
 * start as the test answers it, by default a refusal because Mokly is busy.
 */

/** The name that the API proposes for the new branch. */
export const proposed = "octocat/lisbon-7k2q";

/** A refusal of a start because Mokly is busy. */
function busy(): Response {
  const { status, body } = apiFailure("unavailable");
  return new Response(body, {
    status,
    headers: { "content-type": "application/json" },
  });
}

/**
 * Answer the dialog's reads, and each start with `start`, by default a
 * refusal because Mokly is busy. Return the starts, in order.
 */
export function answering(
  t: TestContext,
  start: () => Response | Promise<Response> = busy,
): Request[] {
  const starts: Request[] = [];
  const middleware: Middleware = {
    onRequest({ request, schemaPath }) {
      switch (schemaPath) {
        case "/v1/projects/{projectId}/agent-branches/name-suggestion":
          return Response.json({ name: proposed });
        case "/v1/projects/{projectId}/start-branches":
          return Response.json({
            items: [{ name: "main", default: true, committedAt: null }],
            nextCursor: null,
          });
        case "/v1/projects/{projectId}/agent-branches":
          starts.push(request);
          return start();
        default:
          throw new Error(`[app/tests] the dialog sent ${schemaPath}`);
      }
    },
  };
  api.use(middleware);
  setCsrfToken("test-token");
  t.after(() => {
    api.eject(middleware);
    setCsrfToken("");
  });
  return starts;
}

/** The dialog for a reader who can start a branch, on the bar's `main`. */
export async function drawDialog(): Promise<void> {
  const { NewBranchDialog } = await import("../../../viewer/panels/new-branch");
  const nothing = () => undefined;
  render(
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(NewBranchDialog, {
        project: building,
        access: {
          kind: "can-start",
          owner: false,
          signInRequired: false,
          spent: null,
        },
        readerId: "reader",
        models: readModels,
        named: "main",
        kept: undefined,
        onClose: nothing,
        onStarted: nothing,
        onSpent: nothing,
        exits: {
          openBilling: nothing,
          openAgents: nothing,
          recheckSpent: nothing,
        },
      }),
    }),
  );
}
