import "../../dom";

import { registerHooks } from "node:module";
import type { TestContext } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { fireEvent, render, screen } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";
import { createElement } from "react";

import { api, setCsrfToken } from "../../../api/client";
import type { ApiReason } from "../../../api/reasons";
import { ConfigurationProvider } from "../../../data/configuration-provider";
import { apiFailure } from "../../api-responses";
import { configuration } from "../../data/agent-fixtures";
import { noContext } from "../agent/context-fixture";
import { building } from "../stage-view-fixtures";

/*
 * What the tests of the New branch dialog share: the dialog in a DOM, with its own state and its one write, under
 * the app's configuration answer, and the API's answers: one page of start
 * branches, a search that the route refuses, and a start that Mokly refuses because it is busy, or because
 * the operator paused agent messages. Expo Router resolves to the
 * press doubles, and `@mokly/ui`, which exports only its ES modules, through
 * its `import` condition.
 */
const pressDoubles = new URL("../../press-doubles.ts", import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "expo-router")
      return { url: pressDoubles, shortCircuit: true };
    if (specifier.startsWith("@mokly/ui/"))
      return next(specifier, {
        ...context,
        conditions: [...context.conditions, "import"],
      });
    return next(specifier, context);
  },
});

/** The API's answer that refuses a request with this reason. */
function refusal(reason: ApiReason): Response {
  const { status, body } = apiFailure(reason);
  return new Response(body, {
    status,
    headers: { "content-type": "application/json" },
  });
}

/**
 * Answer the dialog's reads, with the configuration answer that `paused`
 * gives, and paused after a start that was refused as paused, refuse each search of the start branches with `refuseSearch`, and refuse
 * each start with `reason`. Return the starts, in order,
 * and the configuration reads.
 */
export function answering(
  t: TestContext,
  {
    reason = "unavailable",
    paused = false,
    refuseSearch = () => "unavailable",
  }: {
    reason?: "unavailable" | "agent-messages-paused";
    paused?: boolean;
    refuseSearch?: (text: string) => ApiReason;
  } = {},
): Request[] & { reads: number } {
  const starts = Object.assign([] as Request[], { reads: 0 });
  const middleware: Middleware = {
    onRequest({ request, schemaPath }) {
      const search = new URL(request.url).searchParams.get("search");
      switch (schemaPath) {
        case "/v1/configuration":
          starts.reads += 1;
          return Response.json(
            configuration({
              agentMessages:
                !paused &&
                (starts.length === 0 || reason !== "agent-messages-paused"),
            }),
          );
        case "/v1/projects/{projectId}/start-branches":
          if (search !== null) return refusal(refuseSearch(search));
          return Response.json({
            items: [{ name: "main", default: true, committedAt: null }],
            nextCursor: null,
          });
        case "/v1/projects/{projectId}/agent-branches": {
          starts.push(request);
          return refusal(reason);
        }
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
  const dialog = createElement(NewBranchDialog, {
    project: building,
    access: {
      kind: "can-start",
      owner: false,
      signInRequired: false,
      spent: null,
    },
    readerId: "reader",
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
    context: noContext,
  });
  render(
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(ConfigurationProvider, null, dialog),
    }),
  );
}

/** Write the reader's words in the dialog's message field. */
export function write(words: string): void {
  fireEvent.change(screen.getByRole("textbox", { name: "Message Claude" }), {
    target: { value: words },
  });
}

/** Create's name, and whether it is disabled. */
export function create(): { label: string | null; disabled: boolean } {
  const control = screen.getByTestId("new-branch-create");
  return {
    label: control.getAttribute("aria-label"),
    disabled: control.getAttribute("aria-disabled") === "true",
  };
}
