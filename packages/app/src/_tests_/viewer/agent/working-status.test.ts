import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";

import { act, renderHook } from "@testing-library/react";

import type { AgentFollowState } from "../../../data/agent-follow-state";
import type { AgentSessionEvent } from "../../../data/agent-sessions";
import {
  useWorkingStarts,
  useWorkingStatus,
} from "../../../viewer/agent/use-working-status";
import {
  agentMessage,
  agentSession,
  agentStart,
} from "../../data/agent-fixtures";

import { failedTurn } from "./failed-turn-fixture";

/*
 * What the Agent tab's status says to a screen reader, and when, as the
 * follow's complete reads come.
 */

const turns = failedTurn("agent_failed");
const running = turns.slice(0, 3);

/** The follow after a complete read of the session `id`. */
function shows(
  events: AgentSessionEvent[],
  id = "session-1",
): AgentFollowState {
  const last = events.at(-1);
  const activity =
    last === undefined || last.kind === "turn-end" ? "idle" : "running";
  const session = agentSession({
    id,
    activity,
    lastSequence: last?.sequence ?? 0,
  });
  return {
    branchId: "made-branch",
    branch: { status: "loading" },
    sessions: { status: "ready", value: [session] },
    events: { sessionId: id, state: { status: "ready", value: events } },
    settled: { session, events },
  };
}

function status(
  t: TestContext,
  follow: AgentFollowState | undefined,
  started = false,
) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const refresh = t.mock.fn();
  const answer = started ? agentStart() : undefined;
  const apply = () => undefined;
  const hook = renderHook(
    (shown: AgentFollowState | undefined) => {
      const { starts } = useWorkingStarts(apply, answer);
      return useWorkingStatus(starts, shown, refresh);
    },
    { initialProps: follow },
  );
  return {
    refresh,
    show: hook.rerender,
    word: () => hook.result.current,
    pass: (milliseconds: number) => act(() => t.mock.timers.tick(milliseconds)),
  };
}

/** The follow while the log's first read runs. */
const opening: AgentFollowState = { ...shows([]), settled: undefined };

test("the status stands empty, says Working when work starts, and empties after five seconds of the same work", (t) => {
  const tab = status(t, opening);
  tab.show(shows([]));
  tab.pass(10_000);
  assert.equal(tab.word(), undefined, "idle");
  tab.show(shows(running));
  assert.equal(tab.word(), undefined, "before the word");
  tab.pass(100);
  assert.equal(tab.word(), "Working");
  tab.show(shows([...running, agentMessage(4)]));
  tab.pass(4_900);
  assert.equal(tab.word(), "Working");
  tab.pass(100);
  assert.equal(tab.word(), undefined, "after the word");
  tab.show(shows([...running, agentMessage(4), agentMessage(5)]));
  tab.pass(100);
  assert.equal(tab.word(), undefined, "the same work");
  assert.equal(tab.refresh.mock.callCount(), 0);
});

test("the status says a start that ends at once, and empties before the word of the next start", (t) => {
  const tab = status(t, opening);
  tab.show(shows([]));
  tab.show(shows(running));
  tab.show(shows(turns));
  tab.pass(100);
  assert.equal(tab.word(), "Working");
  tab.show(shows([...turns, agentMessage(5)]));
  assert.equal(tab.word(), undefined);
  tab.pass(100);
  assert.equal(tab.word(), "Working");
});

test("the status says nothing for work that is there when the tab or a session opens, and drops the word of the session before", (t) => {
  const tab = status(t, opening);
  tab.show(shows(running));
  tab.pass(100);
  assert.equal(tab.word(), undefined, "the tab opens");
  tab.show(shows(turns));
  tab.show(shows([...turns, agentMessage(5)]));
  tab.pass(100);
  assert.equal(tab.word(), "Working");
  const other = shows(running, "other");
  tab.show({ ...other, settled: undefined });
  assert.equal(tab.word(), undefined, "another session opens");
  tab.show(other);
  tab.pass(100);
  assert.equal(tab.word(), undefined, "its work");
});

test("the status says the first work of a session that this page started", (t) => {
  const tab = status(t, undefined, true);
  tab.show(opening);
  tab.show(shows([agentMessage(1)]));
  tab.pass(100);
  assert.equal(tab.word(), "Working");
});

test("a tab that mounts beside a log that the follow reads asks for a read, and says no work of an older one", (t) => {
  const tab = status(t, shows([]));
  assert.equal(tab.refresh.mock.callCount(), 1);
  tab.show(shows(running));
  tab.pass(100);
  assert.equal(tab.word(), undefined);
});
