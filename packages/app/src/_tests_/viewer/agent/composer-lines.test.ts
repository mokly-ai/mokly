import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createElement } from "react";

import type { AgentFollowState } from "../../../data/agent-follow-state";
import type { AgentSession } from "../../../data/agent-sessions";
import { defaultModelChoice } from "../../../viewer/agent/model";
import type { SkippedLogin } from "../../../viewer/agent/skipped-login";
import { agentView, composerLines } from "../../../viewer/agent/state";
import type { TabAccess } from "../../../viewer/agent/state";
import type { AgentTabState } from "../../../viewer/agent/use-agent-tab";
import { agentBranch, agentSession } from "../../data/agent-fixtures";
import { ConfiguredPage } from "../../data/configured-page";
import { project } from "../stage-view-fixtures";

import { noContext } from "./context-fixture";
import { noFiles } from "./files-fixture";
import { madeBranch } from "./made-branch-fixture";

/*
 * The lines over the reader's own composer, in a DOM: the line of a skipped
 * login, the reader's own with Replace, which opens the reader's Agents
 * pane, and the workspace's with no Replace, and the credit line of the
 * reader's own session, nearest the composer. Expo Router resolves to the
 * press doubles, and `@mokly/ui`, which exports only its ES modules, to them.
 */

// A Team pool names its renewal day in the reader's time zone.
process.env.TZ = "UTC";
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

const reader = { id: "reader", name: "Jo" };

function tabState(selected: string): AgentTabState {
  const nothing = () => undefined;
  return {
    choice: { selected, draft: selected === "draft" },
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

/**
 * Draw the tab on the reader's own session or on the draft tab, with the
 * line of `skipped` and the session's `credits`, and say what stands over
 * the composer: the line of a skipped login, Replace, and every line with
 * its tone, from the top.
 */
async function drawn(
  selected: "own" | "draft",
  skipped: SkippedLogin | undefined,
  credits: AgentSession["credits"] = null,
) {
  const { AgentPanel } = await import("../../../viewer/agent-panel");
  const own = agentSession({
    id: "own",
    title: "Hero",
    starter: reader,
    credits,
  });
  const follow: AgentFollowState = {
    branchId: "made-branch",
    branch: { status: "ready", value: agentBranch() },
    sessions: { status: "ready", value: [own] },
    events: { sessionId: own.id, state: { status: "ready", value: [] } },
  };
  const access: TabAccess = {
    kind: "can-start",
    owner: false,
    signInRequired: false,
    spent: null,
  };
  const tab = tabState(selected);
  const opened: string[] = [];
  const nothing = () => undefined;
  render(
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(
        ConfiguredPage,
        null,
        createElement(AgentPanel, {
          project,
          readerId: reader.id,
          access,
          view: agentView({
            access,
            follow,
            shown: madeBranch,
            readerId: reader.id,
            choice: tab.choice,
            refusals: {},
          }),
          follow,
          apply: nothing,
          refresh: nothing,
          skipped,
          onRetryWorkspace: nothing,
          onRetryListed: nothing,
          onNewThread: nothing,
          tab,
          field: { current: null },
          exits: {
            openBilling: () => opened.push("billing"),
            openAgents: () => opened.push("agents"),
            recheckSpent: nothing,
          },
        }),
      ),
    }),
  );
  const field = screen.getByRole("textbox", { name: "Message Claude" });
  const line = screen
    .queryAllByRole("status")
    .find((status) => status.textContent?.includes("stopped working"));
  const replace = screen.queryByRole("button", { name: "Replace" });
  if (replace) fireEvent.click(replace);
  const lines = [...document.querySelectorAll(".mbk-agent-line")]
    .filter(
      (over) =>
        (over.compareDocumentPosition(field) &
          Node.DOCUMENT_POSITION_FOLLOWING) !==
        0,
    )
    .map((over) => [over.getAttribute("data-tone"), over.textContent]);
  const drawnLine = {
    words: line?.textContent,
    overComposer:
      line !== undefined &&
      (line.compareDocumentPosition(field) &
        Node.DOCUMENT_POSITION_FOLLOWING) !==
        0,
    replace: replace !== null,
    opened,
    lines,
  };
  cleanup();
  return drawnLine;
}

test("the line of a skipped login stands over the reader's own composer, in a session and in a draft, with Replace for the reader's own login only", async () => {
  const personal = {
    words: "Your Claude login stopped workingReplace",
    overComposer: true,
    replace: true,
    opened: ["agents"],
    lines: [["warning", "Your Claude login stopped workingReplace"]],
  };
  assert.deepEqual(await drawn("own", "personal"), personal);
  assert.deepEqual(await drawn("draft", "personal"), personal);
  assert.deepEqual(await drawn("own", "workspace"), {
    words: "This workspace’s Claude login stopped working",
    overComposer: true,
    replace: false,
    opened: [],
    lines: [["warning", "This workspace’s Claude login stopped working"]],
  });
});

test("the credit line of the reader's own session stands nearest the composer, under the line of a skipped login, and a draft draws none", async () => {
  const atLimit = {
    kind: "spent",
    resetsAt: "2026-10-15T09:00:00Z",
    spentCents: 5000,
    limitCents: 5000,
  } as const;
  assert.deepEqual((await drawn("own", "workspace", atLimit)).lines, [
    ["warning", "This workspace’s Claude login stopped working"],
    ["warning", "Mokly credits are used up until 15 Oct"],
  ]);
  const pool = {
    kind: "pool",
    leftCents: 940,
    resetsAt: "2026-10-15T09:00:00Z",
    low: false,
  } as const;
  assert.deepEqual((await drawn("own", undefined, pool)).lines, [
    [null, "On Mokly credits · $9.40 left until 15 Oct"],
  ]);
  assert.deepEqual((await drawn("draft", undefined, pool)).lines, []);
});

test("the lines over the composer stand in their order, the credit line nearest the composer", () => {
  assert.deepEqual(composerLines({ skipped: "skipped", credit: "credit" }), [
    "skipped",
    "credit",
  ]);
  assert.deepEqual(composerLines({ skipped: undefined, credit: "credit" }), [
    "credit",
  ]);
  assert.deepEqual(
    composerLines<string>({ skipped: undefined, credit: undefined }),
    [],
  );
});
