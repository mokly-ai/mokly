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
import { ConfigurationProvider } from "../../../data/configuration-provider";
import { apiFailure } from "../../api-responses";
import { configuration } from "../../data/agent-fixtures";
import { noContext } from "../agent/context-fixture";
import { reduceMotion } from "../agent/own-session";
import { building } from "../stage-view-fixtures";

/*
 * The New branch dialog in a DOM, with its own state and its one write, under
 * the app's configuration answer, and the API's answers: one page of start
 * branches, and a start that Mokly refuses because it is busy, or because
 * the operator paused agent messages. Expo Router resolves to the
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

/**
 * Answer the dialog's reads, with the configuration answer that `paused`
 * gives, and refuse each start with `reason`. Return the starts, in order,
 * and the configuration reads.
 */
function answering(
  t: TestContext,
  {
    reason = "unavailable",
    paused = false,
  }: {
    reason?: "unavailable" | "agent-messages-paused";
    paused?: boolean;
  } = {},
): Request[] & { reads: number } {
  const starts = Object.assign([] as Request[], { reads: 0 });
  const middleware: Middleware = {
    onRequest({ request, schemaPath }) {
      switch (schemaPath) {
        case "/v1/configuration":
          starts.reads += 1;
          return Response.json(configuration({ agentMessages: !paused }));
        case "/v1/projects/{projectId}/start-branches":
          return Response.json({
            items: [{ name: "main", default: true, committedAt: null }],
            nextCursor: null,
          });
        case "/v1/projects/{projectId}/agent-branches": {
          starts.push(request);
          const { status, body } = apiFailure(reason);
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

/**
 * The dialog for a reader who can start a branch, on the bar's `main`, while
 * the page's answer says `paused` or not.
 */
async function drawDialog(paused = false): Promise<void> {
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
    paused,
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

test("Create is disabled while the message field is blank, empty or only white space, also after the start-branch read ends and while it reads Try again", async (t) => {
  reduceMotion(t);
  const starts = answering(t);
  await drawDialog();
  // The read has ended: the top row names `main`.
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
  // The start names no branch: the API makes the name from the message.
  assert.deepEqual(await starts[0]?.json(), {
    startBranch: "main",
    message: "Give the cards one height",
    model: "opus",
    effort: "high",
  });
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

/** The lines over the dialog's field: tone, words, and whether one has an action. */
function lines(): (string | boolean | null)[][] {
  return [...document.querySelectorAll(".mbk-agent-line")].map((line) => [
    line.getAttribute("data-tone"),
    line.textContent,
    line.querySelector("button") !== null,
  ]);
}

test("while agent messages are paused, the first message shows the quiet line, Create is off and Enter sends nothing", async (t) => {
  reduceMotion(t);
  const starts = answering(t, { paused: true });
  await drawDialog(true);
  await screen.findByRole(
    "button",
    { name: "Start from main" },
    { timeout: 10_000 },
  );
  write("Give the cards one height");
  assert.deepEqual(lines(), [
    ["warning", "Agent messages are paused for now", false],
  ]);
  assert.deepEqual(create(), { label: "Create", disabled: true });
  await act(async () => {
    enter();
  });
  assert.equal(starts.length, 0, "Enter sends nothing");
});

test("a start refused as paused keeps the message, shows the line and reads the answer again", async (t) => {
  reduceMotion(t);
  const starts = answering(t, { reason: "agent-messages-paused" });
  await drawDialog();
  await screen.findByRole(
    "button",
    { name: "Start from main" },
    { timeout: 10_000 },
  );
  assert.deepEqual(lines(), []);
  write("Give the cards one height");
  await act(async () => {
    fireEvent.click(screen.getByTestId("new-branch-create"));
  });
  await waitFor(
    () =>
      assert.deepEqual(lines(), [
        ["warning", "Agent messages are paused for now", false],
      ]),
    { timeout: 10_000 },
  );
  assert.equal(starts.length, 1);
  assert.equal(
    (
      screen.getByRole("textbox", {
        name: "Message Claude",
      }) as HTMLTextAreaElement
    ).value,
    "Give the cards one height",
  );
  assert.deepEqual(screen.queryAllByRole("alert"), []);
  await waitFor(() => assert.equal(starts.reads, 2));
});
