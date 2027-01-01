import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";
import { createElement } from "react";

import { api, setCsrfToken } from "../../../api/client";
import type { AgentFollowState } from "../../../data/agent-follow-state";
import type { AgentSession } from "../../../data/agent-sessions";
import { defaultModelChoice } from "../../../viewer/agent/model";
import { agentView } from "../../../viewer/agent/state";
import type { AgentTabState } from "../../../viewer/agent/use-agent-tab";
import type { AgentPanelProps } from "../../../viewer/agent-panel";
import { agentBranch, agentSession } from "../../data/agent-fixtures";
import { ConfiguredPage } from "../../data/configured-page";
import { project } from "../stage-view-fixtures";

import { noContext } from "./context-fixture";
import { noFiles } from "./files-fixture";
import { madeBranch } from "./made-branch-fixture";

/*
 * The tab row of the Agent tab in a DOM: the × of the shown tab and the
 * session history share one write, which the reader sees working and whose
 * refusal stands above the row by the Write failure rule. Expo Router
 * resolves to the press doubles, and `@mokly/ui`, which exports only its
 * ES modules, to them; the API answers through a held middleware.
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
const shown = agentSession({ id: "shown", title: "Hero", starter: reader });
const hidden = agentSession({
  id: "hidden",
  title: "Footer",
  starter: reader,
  hidden: true,
});

/** Hold every request until the test answers it, and count them. */
function heldApi(t: TestContext) {
  const requests: Request[] = [];
  const answers: ((response: Response) => void)[] = [];
  const mock: Middleware = {
    onRequest({ request }) {
      requests.push(request);
      return new Promise<Response>((resolve) => answers.push(resolve));
    },
  };
  api.use(mock);
  setCsrfToken("test-token");
  t.after(() => {
    api.eject(mock);
    setCsrfToken("");
  });
  const busy = () =>
    Response.json(
      {
        error: {
          code: "unavailable",
          reason: "unavailable",
          message: "Busy",
          request_id: "req_tab_refused",
        },
      },
      { status: 503 },
    );
  return {
    requests,
    async refuse() {
      await act(async () => {
        answers.shift()?.(busy());
        await setImmediate();
        await setImmediate();
      });
    },
  };
}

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

async function drawPanel(sessions = [hidden, shown]): Promise<void> {
  const { AgentPanel } = await import("../../../viewer/agent-panel");
  const follow: AgentFollowState = {
    branchId: "made-branch",
    branch: { status: "ready", value: agentBranch() },
    sessions: { status: "ready", value: sessions },
    events: { sessionId: shown.id, state: { status: "ready", value: [] } },
  };
  const access = { kind: "read-only" } as const;
  const tab = tabState();
  const props: AgentPanelProps = {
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
    apply: () => undefined,
    refresh: () => undefined,
    onRetryWorkspace: () => undefined,
    onRetryListed: () => undefined,
    onNewThread: () => undefined,
    tab,
    field: { current: null },
    exits: {
      openBilling: () => undefined,
      openAgents: () => undefined,
      recheckSpent: () => undefined,
    },
  };
  await act(async () => {
    render(
      createElement(SharedUiThemeProvider, {
        theme: paletteUiTheme("light"),
        children: createElement(
          ConfiguredPage,
          null,
          createElement(AgentPanel, props),
        ),
      }),
    );
  });
}

/** The parts of the refusal around the tab row, in document order. */
function refusalAroundRow(): string[] {
  const row = screen.getByRole("navigation", { name: "Sessions" });
  const frame = row.closest(".fo-write-failure");
  if (frame === null) return ["no fo-write-failure frame"];
  return [...frame.children].map((part) => {
    if (part.matches('p.fo-copy[role="alert"]'))
      return "cause: " + part.textContent;
    if (part.contains(row)) return "row";
    if (part.matches("details.fo-error-details"))
      return "Details: " + part.querySelector("code")?.textContent;
    return "other";
  });
}

test("the shown tab's × works busy, refuses a second press, holds the session history, and a refused hide stands above the row", async (t) => {
  const held = heldApi(t);
  await drawPanel();
  const close = screen.getByRole("button", { name: "Close Hero" });
  // Testing Library wraps each event in `act`; the hide stays held.
  fireEvent.click(close);
  fireEvent.click(close);
  assert.equal(held.requests.length, 1);
  assert.equal(close.getAttribute("aria-busy"), "true");
  const history = screen.getByRole("button", { name: "Session history" });
  assert.equal(history.getAttribute("aria-disabled"), "true");

  await held.refuse();
  assert.deepEqual(refusalAroundRow(), [
    "cause: Mokly is busy. Try again in a moment.",
    "row",
    "Details: req_tab_refused",
  ]);
});

/**
 * Open the session history and wait for one session of its list. The menu
 * draws its list only after a timer measured the button that opens it.
 */
function openedHistoryEntry(session: AgentSession) {
  fireEvent.click(screen.getByRole("button", { name: "Session history" }));
  return screen.findByRole(
    "menuitem",
    { name: new RegExp(session.title ?? "") },
    { timeout: 10_000 },
  );
}

test("a refused show from the session history stands above the row", async (t) => {
  const held = heldApi(t);
  await drawPanel();
  fireEvent.click(await openedHistoryEntry(hidden));
  assert.equal(held.requests.length, 1);
  await held.refuse();
  assert.deepEqual(refusalAroundRow(), [
    "cause: Mokly is busy. Try again in a moment.",
    "row",
    "Details: req_tab_refused",
  ]);
});

test("while a show from the session history runs, the × waits disabled and a screen reader hears only the show", async (t) => {
  const held = heldApi(t);
  await drawPanel();
  fireEvent.click(await openedHistoryEntry(hidden));
  assert.equal(held.requests.length, 1);
  const close = screen.getByRole("button", { name: "Close Hero" });
  assert.deepEqual(
    [close.getAttribute("aria-disabled"), close.getAttribute("aria-busy")],
    ["true", null],
  );
  assert.equal(
    screen
      .getByRole("button", { name: "Session history" })
      .getAttribute("aria-busy"),
    "true",
  );
  assert.deepEqual(
    // The tab's own status, which stands first, says nothing.
    screen.queryAllByRole("status").map((status) => status.textContent),
    ["", "Showing the tab…"],
  );
});

test("a reader who cannot start and has hidden every tab sees an empty body under the tab row", async () => {
  await drawPanel([hidden]);
  // The text, not the element, so a failure prints what the body says.
  assert.equal(screen.queryByText("New session")?.textContent, undefined);
  assert.equal(
    screen.getByRole("button", { name: "Session history" }).textContent,
    "",
  );
});
