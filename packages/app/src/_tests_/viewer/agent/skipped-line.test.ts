import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createElement } from "react";

import type { AgentFollowState } from "../../../data/agent-follow-state";
import { defaultModelChoice } from "../../../viewer/agent/model";
import type { SkippedLogin } from "../../../viewer/agent/skipped-login";
import { agentView } from "../../../viewer/agent/state";
import type { TabAccess } from "../../../viewer/agent/state";
import type { AgentTabState } from "../../../viewer/agent/use-agent-tab";
import { agentBranch, agentSession } from "../../data/agent-fixtures";
import { project } from "../stage-view-fixtures";

/*
 * The line of a skipped login over the reader's own composer, in a DOM:
 * the reader's own login with Replace, which opens the reader's Agents pane,
 * and the workspace's with no Replace. Expo Router resolves to the press
 * doubles, and `@mokly/ui`, which exports only its ES modules, to them.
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

const reader = { id: "reader", name: "Jo" };
const own = agentSession({ id: "own", title: "Hero", starter: reader });

function tabState(selected: string): AgentTabState {
  const nothing = () => undefined;
  return {
    choice: { selected, draft: selected === "draft" },
    select: nothing,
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
      leave: nothing,
      clearError: nothing,
      label: (resting) => resting,
      around: (control) => control,
    },
    sendFrom: nothing,
    sendAgain: nothing,
    again: undefined,
    refusal: undefined,
    sentKey: undefined,
  };
}

/**
 * Draw the tab on the reader's own session or on the draft tab, with the
 * line of `skipped`, and say what stands over the composer.
 */
async function drawn(selected: "own" | "draft", skipped: SkippedLogin) {
  const { AgentPanel } = await import("../../../viewer/agent-panel");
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
      children: createElement(AgentPanel, {
        project,
        readerId: reader.id,
        access,
        view: agentView({
          access,
          follow,
          start: { status: "loading" },
          readerId: reader.id,
          choice: tab.choice,
          refusal: undefined,
        }),
        follow,
        apply: nothing,
        refresh: nothing,
        skipped,
        onRetryWorkspace: nothing,
        onRetryStart: nothing,
        tab,
        field: { current: null },
        exits: {
          openBilling: () => opened.push("billing"),
          openAgents: () => opened.push("agents"),
          recheckSpent: nothing,
        },
      }),
    }),
  );
  const field = screen.getByRole("textbox", { name: "Message Claude" });
  const line = screen
    .queryAllByRole("status")
    .find((status) => status.textContent?.includes("stopped working"));
  const replace = screen.queryByRole("button", { name: "Replace" });
  if (replace) fireEvent.click(replace);
  const drawnLine = {
    words: line?.textContent,
    overComposer:
      line !== undefined &&
      (line.compareDocumentPosition(field) &
        Node.DOCUMENT_POSITION_FOLLOWING) !==
        0,
    replace: replace !== null,
    opened,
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
  };
  assert.deepEqual(await drawn("own", "personal"), personal);
  assert.deepEqual(await drawn("draft", "personal"), personal);
  assert.deepEqual(await drawn("own", "workspace"), {
    words: "This workspace’s Claude login stopped working",
    overComposer: true,
    replace: false,
    opened: [],
  });
});
