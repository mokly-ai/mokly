import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";

import { act, renderHook } from "@testing-library/react";

import type { AgentLogin } from "../../../api/types";
import type { AgentFollowState } from "../../../data/agent-follow-state";
import type { AgentSessionEvent } from "../../../data/agent-sessions";
import {
  agentsPaneOpen,
  ownFailedTurn,
  skippedLogin,
} from "../../../viewer/agent/skipped-login";
import { agentView } from "../../../viewer/agent/state";
import { useSkippedLogin } from "../../../viewer/agent/use-skipped-login";
import {
  agentBranch,
  agentMessage,
  agentRequests,
  agentSession,
} from "../../data/agent-fixtures";

import { madeBranch } from "./made-branch-fixture";

/*
 * The line of a skipped login over the reader's composer: which login it
 * names, and when the tab reads the logins again, through the real API
 * client, whose answers `agentRequests` gives.
 */

const login = (state: AgentLogin["state"]): AgentLogin => ({
  agent: "claude",
  kind: "subscription",
  state,
});

test("the line names the reader's own refused login, or for a reader with none the workspace's refused login, and a ready own login gives none", () => {
  const cases: [string, AgentLogin[], AgentLogin[], string | undefined][] = [
    ["own refused", [login("refused")], [], "personal"],
    [
      "own refused over a ready workspace login",
      [login("refused")],
      [login("ready")],
      "personal",
    ],
    [
      "own ready over a refused workspace login",
      [login("ready")],
      [login("refused")],
      undefined,
    ],
    [
      "none of their own, the workspace's refused",
      [],
      [login("refused")],
      "workspace",
    ],
    [
      "none of their own, the workspace's ready",
      [],
      [login("ready")],
      undefined,
    ],
    ["no login at all", [], [], undefined],
  ];
  for (const [name, personal, workspace, line] of cases)
    assert.equal(skippedLogin({ personal, workspace }), line, name);
});

test("only the settings key of either Agents pane says that an Agents pane is open", () => {
  assert.equal(agentsPaneOpen("?settings=agents"), true);
  assert.equal(agentsPaneOpen("?branch=main&settings=workspace-agents"), true);
  assert.equal(agentsPaneOpen("?settings=billing"), false);
  assert.equal(agentsPaneOpen("?branch=main"), false);
});

const reader = { id: "reader", name: "Jo" };
const createdAt = "2026-12-09T12:00:00Z";

/** The end of a turn of the session's own thread, in `state`. */
function turnEnd(
  sequence: number,
  state: "finished" | "failed",
): AgentSessionEvent {
  return {
    kind: "turn-end",
    sequence,
    createdAt,
    turnId: "t" + sequence,
    thread: null,
    state,
    cause: null,
    durationMs: 1_000,
    files: [],
    omittedFileCount: 0,
    filesUnavailable: true,
    error: state === "failed" ? { code: "runner", message: "No." } : null,
    endReason: null,
  };
}

test("the key of a failed turn is the end of the newest failed turn of the reader's own shown session", () => {
  const own = agentSession({ id: "own", starter: reader });
  const theirs = agentSession({
    id: "theirs",
    starter: { id: "alex", name: "Alex" },
  });
  const key = (shown: string, events: AgentSessionEvent[]) => {
    const follow: AgentFollowState = {
      branchId: "made-branch",
      branch: { status: "ready", value: agentBranch() },
      sessions: { status: "ready", value: [theirs, own] },
      events: { sessionId: shown, state: { status: "ready", value: events } },
    };
    const view = agentView({
      access: {
        kind: "can-start",
        owner: false,
        signInRequired: false,
        spent: null,
      },
      follow,
      shown: madeBranch,
      readerId: reader.id,
      choice: { selected: shown, draft: false },
      refusal: undefined,
    });
    return ownFailedTurn(view, follow, reader.id);
  };
  const ended = [agentMessage(1), turnEnd(2, "failed"), turnEnd(4, "failed")];
  assert.equal(key("own", ended), 4);
  assert.equal(
    key("own", [agentMessage(1), turnEnd(2, "finished")]),
    undefined,
  );
  // Another member's session has no composer of the reader's.
  assert.equal(key("theirs", ended), undefined);
});

/** One answer of a list of logins. */
const page = (...items: AgentLogin[]) =>
  Response.json({ items, nextCursor: null });

/** What the line's hook takes, which each test changes as the tab does. */
type LineProps = Parameters<typeof useSkippedLogin>[0];

/** The line, with the moments of its reads given by the test. */
function lineOf(t: TestContext, ...answers: Response[]) {
  const requests = agentRequests(t, ...answers);
  const initialProps: LineProps = {
    workspaceId: "workspace",
    composer: true,
    failedTurn: undefined,
    agentsPane: false,
  };
  const hook = renderHook((props: LineProps) => useSkippedLogin(props), {
    initialProps,
  });
  return { ...hook, requests };
}

/** Let the reads that a change started answer. */
async function settle(change: () => void = () => undefined): Promise<void> {
  await act(async () => {
    change();
    await setImmediate();
    await setImmediate();
  });
}

test("the logins are read while the reader has a composer, and again when a turn of the reader's own session ends failed, when an Agents pane closes and when the tab shows again", async (t) => {
  const { result, rerender, requests } = lineOf(
    t,
    page(login("refused")),
    page(),
    page(login("ready")),
    page(),
    page(),
    page(login("refused")),
    page(),
    page(),
  );
  const props: LineProps = {
    workspaceId: "workspace",
    composer: true,
    failedTurn: undefined,
    agentsPane: false,
  };
  await settle();
  assert.equal(result.current, "personal");

  await settle(() => rerender({ ...props, failedTurn: 7 }));
  assert.equal(result.current, undefined);

  await settle(() => rerender({ ...props, failedTurn: 7, agentsPane: true }));
  assert.equal(requests.length, 4);
  await settle(() => rerender({ ...props, failedTurn: 7 }));
  assert.equal(result.current, "workspace");

  await settle(() => document.dispatchEvent(new Event("visibilitychange")));
  assert.equal(result.current, undefined);

  // Without a composer the tab neither reads nor shows a line.
  await settle(() => rerender({ ...props, composer: false, failedTurn: 9 }));
  await settle(() => document.dispatchEvent(new Event("visibilitychange")));
  assert.equal(result.current, undefined);
  assert.deepEqual(
    requests.map((request) => new URL(request.url).pathname),
    [
      "/v1/account/agent-logins",
      "/v1/workspaces/workspace/agent-logins",
      "/v1/account/agent-logins",
      "/v1/workspaces/workspace/agent-logins",
      "/v1/account/agent-logins",
      "/v1/workspaces/workspace/agent-logins",
      "/v1/account/agent-logins",
      "/v1/workspaces/workspace/agent-logins",
    ],
  );
});

/** A refusal of a read, with its reason. */
function refused(status: number, reason: string): Response {
  return Response.json(
    { error: { code: reason, reason, message: "No.", request_id: "r" } },
    { status },
  );
}

test("a read of the workspace's logins that the API refuses, as for a project guest, reads as no workspace login", async (t) => {
  const { result } = lineOf(
    t,
    page(login("refused")),
    refused(404, "not-found"),
  );
  await settle();
  assert.equal(result.current, "personal");
});

test("a read of the reader's own logins that fails shows no line", async (t) => {
  const { result } = lineOf(
    t,
    refused(503, "unavailable"),
    page(login("refused")),
  );
  await settle();
  assert.equal(result.current, undefined);
});
