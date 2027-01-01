import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { createElement } from "react";

import { ApiError } from "../../../api/errors";
import { defaultModelChoice } from "../../../viewer/agent/model";
import type { AgentView } from "../../../viewer/agent/state";
import type { AgentTabState } from "../../../viewer/agent/use-agent-tab";
import type { AgentPanelProps } from "../../../viewer/agent-panel";
import { project } from "../stage-view-fixtures";

import { noContext } from "./context-fixture";
import { noFiles } from "./files-fixture";

/*
 * The Agent tab's read of the shown branch in a DOM, as the drawings
 * `agent/reading` and `agent/unreadable` draw it: while the read runs, the
 * body is the waiting region around the tab's state part in its placeholder
 * form, named once by its title, and a failed read stands alone in the body,
 * where the state part stands, as an alert with Try again and Details. Expo
 * Router resolves to the press doubles, and `@mokly/ui`, which exports only
 * its ES modules, to them.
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

/** The tab's own state, which a read's wait and failure never use. */
function tabState(): AgentTabState {
  const nothing = () => undefined;
  return {
    choice: { selected: undefined, draft: false },
    select: nothing,
    selectStarted: nothing,
    openDraft: nothing,
    closeDraft: nothing,
    text: () => "",
    setText: nothing,
    model: defaultModelChoice,
    setModel: nothing,
    send: {
      pending: false,
      error: undefined,
      sendable: true,
      working: false,
      run: async () => undefined,
      leave: () => false,
      clearError: nothing,
      label: (resting) => resting,
      around: (control) => control,
    },
    files: () => noFiles,
    sendFrom: nothing,
    sendAgain: nothing,
    stopRetry: nothing,
    rest: nothing,
    context: noContext,
    refusals: {},
    forgetNoLogin: nothing,
  };
}

/** Draw the tab with `view`, and count the reads that Try again asks for. */
async function drawTab(view: AgentView): Promise<{ reads: number }> {
  const { AgentPanel } = await import("../../../viewer/agent-panel");
  const asked = { reads: 0 };
  const props: AgentPanelProps = {
    project,
    readerId: "reader",
    access: { kind: "read-only" },
    view,
    follow: undefined,
    apply: () => undefined,
    refresh: () => {
      asked.reads += 1;
    },
    onRetryWorkspace: () => undefined,
    onRetryListed: () => undefined,
    onNewThread: () => undefined,
    tab: tabState(),
    field: { current: null },
    exits: {
      openBilling: () => undefined,
      openAgents: () => undefined,
      recheckSpent: () => undefined,
    },
  };
  render(
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(AgentPanel, props),
    }),
  );
  return asked;
}

/**
 * Whether `part` is the one element that its parent holds. Nodes are
 * compared by identity, because a failed comparison of two nodes formats
 * the whole window of happy-dom.
 */
function aloneInParent(part: Element): boolean {
  const parent = part.parentElement;
  return parent?.children.length === 1 && parent.firstElementChild === part;
}

/** Whether the tab row and the composer, which a read must not guess, show. */
function guessedParts(): boolean[] {
  return [
    screen.queryByRole("navigation", { name: "Sessions" }) !== null,
    screen.queryByRole("textbox") !== null,
  ];
}

// Catches a wait that guesses an agent branch's tab row or composer, a
// second name of the read for screen readers, the running glyph left in the
// glyph tile in place of its placeholder, and a state part outside the
// waiting region.
test("while the Agent tab reads the branch, its body is the waiting region around its state part, which names the read once by its title", async () => {
  await drawTab({ kind: "wait" });
  const title = screen.getByRole("heading", {
    name: "Reading the agent branch",
  });
  const region = title.closest('[aria-busy="true"]');
  assert.ok(region, "no waiting region around the state part");
  // The region is the body's one part, and it holds the state part alone.
  assert.ok(aloneInParent(region), "the region is not the body's one part");
  assert.equal(region.textContent, "Reading the agent branch");
  // The tab's own status stands outside the region and says nothing.
  assert.deepEqual(
    screen.queryAllByRole("status").map((status) => status.textContent),
    [""],
  );
  assert.equal(
    region.querySelectorAll("svg").length,
    0,
    "a glyph, not its placeholder",
  );
  assert.equal(
    within(region as HTMLElement).queryAllByRole("button").length,
    0,
  );
  assert.deepEqual(guessedParts(), [false, false]);
});

// Catches a failed read drawn at the top of the body, outside the frame that
// centres it where the state part stands, a Try again that reads nothing,
// and a failure that drops its reference.
test("the Agent tab's failed read stands alone in its body, where the state part stands, as an alert with Try again and Details", async () => {
  const error = new ApiError({
    code: "unavailable",
    reason: "unavailable",
    message: "Busy",
    requestId: "req_branch_read",
    status: 503,
  });
  const asked = await drawTab({ kind: "error", error, read: "branch" });
  const failure = screen.getByRole("alert");
  assert.equal(
    failure.querySelector(".mbk-agent-failure-title")?.textContent,
    "The agent branch couldn’t load",
  );
  // The cloud's frame that centres the failure is the body's one part, and
  // it holds the failure alone.
  const frame = failure.parentElement;
  assert.ok(frame && aloneInParent(failure), "the failure stands beside more");
  assert.equal(frame.className, "fo-agent-tab-failure");
  assert.ok(aloneInParent(frame), "the frame is not the body's one part");
  assert.equal(
    failure.querySelector("details code")?.textContent,
    "req_branch_read",
  );
  fireEvent.click(within(failure).getByRole("button", { name: "Try again" }));
  assert.equal(asked.reads, 1);
  assert.deepEqual(guessedParts(), [false, false]);
});
