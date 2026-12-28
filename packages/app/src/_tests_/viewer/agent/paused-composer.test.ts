import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import type { TestContext } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { act, render, screen } from "@testing-library/react";
import { createElement } from "react";

import { ApiError } from "../../../api/errors";
import type { Configuration } from "../../../api/types";
import type { AgentFollowState } from "../../../data/agent-follow-state";
import { ConfigurationProvider } from "../../../data/configuration-provider";
import { defaultModelChoice } from "../../../viewer/agent/model";
import { sendRefusal } from "../../../viewer/agent/refusals";
import { agentView } from "../../../viewer/agent/state";
import type { TabAccess } from "../../../viewer/agent/state";
import type { AgentTabState } from "../../../viewer/agent/use-agent-tab";
import {
  agentBranch,
  agentRequests,
  agentSession,
  configuration,
  olderConfiguration,
} from "../../data/agent-fixtures";
import { project } from "../stage-view-fixtures";

import { noContext } from "./context-fixture";
import { noFiles } from "./files-fixture";
import { madeBranch } from "./made-branch-fixture";

/*
 * The reader's own composer while the operator pauses agent messages, in a
 * DOM: the quiet warning line over it with no action, and Send off whatever
 * the field holds. A refusal of the last send alone draws nothing.
 * `pause-path.test.ts` runs a refused send through the whole viewer. Expo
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

const reader = { id: "reader", name: "Jo" };
const access: TabAccess = {
  kind: "can-start",
  owner: false,
  signInRequired: false,
  spent: null,
};
const draft = "Make the hero wider";
const paused = new ApiError({
  code: "failed-precondition",
  reason: "agent-messages-paused",
  message: "Agent messages are paused for now.",
  requestId: "01994f10-0000-7000-8000-0000000000dd",
  status: 400,
});

/** The tab's state on the reader's own session, with a draft in the field. */
function tabState(error: ApiError | undefined): AgentTabState {
  const nothing = () => undefined;
  const refused = error && sendRefusal(error);
  return {
    choice: { selected: "own", draft: false },
    select: nothing,
    openDraft: nothing,
    closeDraft: nothing,
    text: () => draft,
    setText: nothing,
    model: defaultModelChoice,
    setModel: nothing,
    send: {
      pending: false,
      error,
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
    rest: nothing,
    context: noContext,
    refusal: refused && { key: "own", refusal: refused },
    sentKey: error ? "own" : undefined,
  };
}

/** Draw the tab, and say what stands over the composer and what Send does. */
async function drawn(
  t: TestContext,
  input: { answer: Configuration; error?: ApiError },
) {
  const requests = agentRequests(
    t,
    Response.json(input.answer),
    Response.json(configuration({ agentMessages: false })),
  );
  const { AgentPanel } = await import("../../../viewer/agent-panel");
  const own = agentSession({ id: "own", title: "Hero", starter: reader });
  const follow: AgentFollowState = {
    branchId: "made-branch",
    branch: { status: "ready", value: agentBranch() },
    sessions: { status: "ready", value: [own] },
    events: { sessionId: own.id, state: { status: "ready", value: [] } },
  };
  const tab = tabState(input.error);
  const nothing = () => undefined;
  // The page reads its answer first, and the tab mounts after it settled.
  const page = (panel: boolean) =>
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(
        ConfigurationProvider,
        null,
        panel &&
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
              refusal: tab.refusal,
            }),
            follow,
            apply: nothing,
            refresh: nothing,
            skipped: undefined,
            onRetryWorkspace: nothing,
            onRetryListed: nothing,
            onNewThread: nothing,
            tab,
            field: { current: null },
            exits: {
              openBilling: nothing,
              openAgents: nothing,
              recheckSpent: nothing,
            },
          }),
      ),
    });
  const view = render(page(false));
  await act(async () => undefined);
  view.rerender(page(true));
  for (let turn = 0; turn < 3; turn += 1) await act(async () => undefined);
  const field = screen.getByRole("textbox", { name: "Message Claude" });
  const lines = [...document.querySelectorAll(".mbk-agent-line")].map(
    (line) => [
      line.getAttribute("data-tone"),
      line.textContent,
      line.querySelector("button") !== null,
    ],
  );
  return {
    lines,
    field: (field as HTMLTextAreaElement).value,
    sendOff: screen
      .getByRole("button", { name: "Send" })
      .hasAttribute("disabled"),
    alerts: screen.queryAllByRole("alert").map((alert) => alert.textContent),
    reads: requests.length,
  };
}

test("while the answer says that agent messages are paused, the quiet line stands over the composer with no action, Send is off and the draft stays", async (t) => {
  assert.deepEqual(
    await drawn(t, { answer: configuration({ agentMessages: false }) }),
    {
      lines: [["warning", "Agent messages are paused for now", false]],
      field: draft,
      sendOff: true,
      alerts: [],
      reads: 1,
    },
  );
});

// Catches a line that stays with the refusal after a newer answer.
test("a send that was refused as paused leaves no line and no failure once the page's answer says that messages are on, and the draft stays with Send on", async (t) => {
  assert.deepEqual(await drawn(t, { answer: configuration(), error: paused }), {
    lines: [],
    field: draft,
    sendOff: false,
    alerts: [],
    reads: 1,
  });
});

test("an answer from an older API, without the switch, leaves the composer as it is: no line and Send on", async (t) => {
  assert.deepEqual(await drawn(t, { answer: olderConfiguration() }), {
    lines: [],
    field: draft,
    sendOff: false,
    alerts: [],
    reads: 1,
  });
});
