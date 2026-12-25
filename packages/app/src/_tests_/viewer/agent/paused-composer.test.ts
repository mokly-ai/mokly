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
import { agentMessagesPaused } from "../../../data/operator-switches";
import { defaultModelChoice } from "../../../viewer/agent/model";
import { sendRefusal } from "../../../viewer/agent/refusals";
import { agentFoot, agentView } from "../../../viewer/agent/state";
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

/*
 * The reader's own composer while the operator pauses agent messages, in a
 * DOM: the quiet warning line over it with no action, and Send off whatever
 * the field holds. A send that the API refused as paused, before the page's
 * answer said so, keeps the draft, shows the same line and reads the answer
 * again. Expo Router resolves to the press doubles, and `@mokly/ui`, which
 * exports only its ES modules, to them.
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
    again: undefined,
    context: noContext,
    refusal: refused && { key: "own", refusal: refused },
    sentKey: error ? "own" : undefined,
    started: undefined,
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
              start: { status: "loading" },
              readerId: reader.id,
              choice: tab.choice,
              refusal: tab.refusal,
              paused: agentMessagesPaused({
                status: "ready",
                value: input.answer,
              }),
            }),
            follow,
            apply: nothing,
            refresh: nothing,
            skipped: undefined,
            onRetryWorkspace: nothing,
            onRetryStart: nothing,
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

test("a send that the API refused as paused keeps the draft, shows the same line in place of a failure and reads the answer again", async (t) => {
  assert.deepEqual(await drawn(t, { answer: configuration(), error: paused }), {
    lines: [["warning", "Agent messages are paused for now", false]],
    field: draft,
    sendOff: false,
    alerts: [],
    reads: 2,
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

test("the foot's rule: the answer holds Send, and a paused refusal alone shows the line without holding it", () => {
  const place = {
    kind: "session",
    session: agentSession({ id: "own", starter: reader }),
  } as const;
  const foot = (input: { paused?: boolean; refused?: boolean }) =>
    agentFoot({
      access,
      readerId: reader.id,
      place,
      paused: input.paused,
      refusal: input.refused ? { kind: "paused" } : undefined,
    });
  assert.deepEqual(foot({ paused: true }), {
    kind: "composer",
    startsFrom: undefined,
    limit: undefined,
    paused: { held: true },
  });
  assert.deepEqual(foot({ refused: true }), {
    kind: "composer",
    startsFrom: undefined,
    limit: undefined,
    paused: { held: false },
  });
  assert.deepEqual(foot({}), {
    kind: "composer",
    startsFrom: undefined,
    limit: undefined,
  });
  assert.deepEqual(sendRefusal(paused), { kind: "paused" });
});
