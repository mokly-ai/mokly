import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import type { TestContext } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { Middleware } from "openapi-fetch";
import { createElement } from "react";

import { api, setCsrfToken } from "../../../api/client";
import { apiFailure } from "../../api-responses";
import { reduceMotion } from "../agent/own-session";
import { building } from "../stage-view-fixtures";

/*
 * The New branch dialog in a DOM, with its own state and its one write, and
 * the API's answers: the proposed name, one page of start branches, and a
 * start that Mokly refuses because it is busy. Expo Router resolves to the
 * press doubles, and `@mokly/ui`, which exports only its ES modules, through
 * its `import` condition. The hook belongs to this file's own test process.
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

/** The name that the API proposes for the new branch. */
const proposed = "octocat/lisbon-7k2q";

/**
 * Answer the dialog's reads, and refuse each start because Mokly is busy.
 * Return the starts, in order.
 */
function answering(t: TestContext): Request[] {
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
        case "/v1/projects/{projectId}/agent-branches": {
          starts.push(request);
          const { status, body } = apiFailure("unavailable");
          return new Response(body, {
            status,
            headers: { "content-type": "application/json" },
          });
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
async function drawDialog(): Promise<void> {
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

/** Write the reader's words in the dialog's message field. */
function write(words: string): void {
  fireEvent.change(screen.getByRole("textbox", { name: "Message Claude" }), {
    target: { value: words },
  });
}

/** Create's name, and whether it is disabled. */
function create(): { label: string | null; disabled: boolean } {
  const control = screen.getByTestId("new-branch-create");
  return {
    label: control.getAttribute("aria-label"),
    disabled: control.getAttribute("aria-disabled") === "true",
  };
}

test("Create is disabled while the message field is blank, empty or only white space, also after the name and start-branch reads end and while it reads Try again", async (t) => {
  reduceMotion(t);
  const starts = answering(t);
  await drawDialog();
  // Both reads have ended: the top row names the proposed name and `main`.
  await screen.findByText(proposed, {}, { timeout: 10_000 });
  await screen.findByRole(
    "button",
    { name: "Start from main" },
    { timeout: 10_000 },
  );

  const blank = { label: "Create", disabled: true };
  assert.deepEqual(create(), blank, "empty");
  write(" \n\t ");
  assert.deepEqual(create(), blank, "only white space");
  write("Give the cards one height");
  assert.deepEqual(create(), { label: "Create", disabled: false }, "words");

  // A refused start keeps the message, and Create reads Try again, which
  // sends the field's message, so a blank field disables it too.
  await act(async () => {
    fireEvent.click(screen.getByTestId("new-branch-create"));
  });
  await waitFor(() => assert.equal(create().label, "Try again"), {
    timeout: 10_000,
  });
  assert.equal(starts.length, 1);
  write("   ");
  assert.deepEqual(create(), { label: "Try again", disabled: true });
  write("");
  assert.deepEqual(create(), { label: "Try again", disabled: true });
});

/** Press Enter in the message field. Return whether the press may start a line. */
function enter(shiftKey = false): boolean {
  return fireEvent.keyDown(
    screen.getByRole("textbox", { name: "Message Claude" }),
    { key: "Enter", shiftKey },
  );
}

test("Enter in the message field presses Create, Shift+Enter starts a line, and Enter does nothing while Create is disabled", async (t) => {
  reduceMotion(t);
  const starts = answering(t);
  await drawDialog();
  await screen.findByText(proposed, {}, { timeout: 10_000 });
  await screen.findByRole(
    "button",
    { name: "Start from main" },
    { timeout: 10_000 },
  );

  assert.equal(enter(), false, "Enter starts no line in a blank field");
  write("Give the cards one height");
  assert.equal(enter(true), true, "Shift+Enter starts a line");
  assert.equal(starts.length, 0, "neither press sends");

  await act(async () => {
    assert.equal(enter(), false, "Enter starts no line");
  });
  await waitFor(() => assert.equal(create().label, "Try again"), {
    timeout: 10_000,
  });
  assert.equal(starts.length, 1, "Enter sends the message once");
});
