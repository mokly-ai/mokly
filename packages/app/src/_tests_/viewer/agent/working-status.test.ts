import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";

import { act, renderHook } from "@testing-library/react";

import { unexpectedError } from "../../../api/errors";
import type { AgentFollowState } from "../../../data/agent-follow-state";
import type {
  AgentSession,
  AgentSessionEvent,
} from "../../../data/agent-sessions";
import { useWorkingStatus } from "../../../viewer/agent/use-working-status";
import { agentMessage, agentSession } from "../../data/agent-fixtures";

import { failedTurn } from "./failed-turn-fixture";

/*
 * What the Agent tab's status says to a screen reader, through the follow
 * states that the tab reads one after the other.
 */

type Activity = AgentSession["activity"];

const [first, second, turn, turnEnd] = failedTurn("agent_failed") as [
  AgentSessionEvent,
  AgentSessionEvent,
  AgentSessionEvent,
  AgentSessionEvent,
];
const waiting = [first, second];
const running = [...waiting, turn];
const ended = [...running, turnEnd];

/** The follow with one session's log on show. */
function shows(
  activity: Activity,
  events: readonly AgentSessionEvent[],
  over: { id?: string; caughtUp?: string } = {},
): AgentFollowState {
  const id = over.id ?? "own";
  return {
    branchId: "made-branch",
    branch: { status: "loading" },
    sessions: { status: "ready", value: [agentSession({ id, activity })] },
    events: { sessionId: id, state: { status: "ready", value: events } },
    caughtUp: over.caughtUp ?? id,
  };
}

/**
 * The status from the follow `initial`. `then` shows the next follow and gives
 * every word that the status then says, in order, over 10 seconds.
 */
function status(
  t: TestContext,
  initial: AgentFollowState | undefined,
  started: string[] = [],
) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const said: string[] = [];
  let last: string | undefined;
  const hook = renderHook(
    (follow: AgentFollowState | undefined) => {
      const word = useWorkingStatus(follow, started);
      if (word !== last && word !== undefined) said.push(word);
      last = word;
      return word;
    },
    { initialProps: initial },
  );
  const settle = () => {
    for (let passed = 0; passed < 10_000; passed += 100)
      act(() => t.mock.timers.tick(100));
    assert.equal(hook.result.current, undefined, "the status keeps its word");
    return said.splice(0);
  };
  return {
    first: settle,
    then(follow: AgentFollowState | undefined) {
      hook.rerender(follow);
      return settle();
    },
    show: (follow: AgentFollowState | undefined) => hook.rerender(follow),
    word: () => hook.result.current,
    pass: (milliseconds: number) => act(() => t.mock.timers.tick(milliseconds)),
  };
}

test("the status says Working once from an idle session to a waiting message and its turn, and again for the next run", (t) => {
  const tab = status(t, shows("idle", []));
  assert.deepEqual(tab.first(), []);
  assert.deepEqual(tab.then(shows("waiting", [first])), ["Working"]);
  assert.deepEqual(tab.then(shows("waiting", waiting)), [], "a second message");
  assert.deepEqual(tab.then(shows("running", waiting)), [], "a turn starts");
  assert.deepEqual(tab.then(shows("running", running)), [], "the turn's event");
  assert.deepEqual(tab.then(shows("idle", ended)), [], "the turn ends");
  const next = [...ended, agentMessage(5)];
  assert.deepEqual(tab.then(shows("waiting", next)), ["Working"]);
});

test("the status says a turn whose waiting message the page never saw wait, and a steering message that waits again", (t) => {
  const tab = status(t, shows("idle", []));
  assert.deepEqual(tab.then(shows("running", running)), ["Working"]);
  const steered = [...running, agentMessage(98)];
  assert.deepEqual(tab.then(shows("running", steered)), []);
  assert.deepEqual(tab.then(shows("waiting", [...steered, turnEnd])), [
    "Working",
  ]);
});

test("the status stands empty before its word, and empties when the work ends", (t) => {
  const tab = status(t, shows("idle", []));
  tab.show(shows("waiting", [first]));
  assert.equal(tab.word(), undefined);
  tab.pass(100);
  assert.equal(tab.word(), "Working");
  tab.show(shows("idle", ended));
  assert.equal(tab.word(), undefined);
});

test("the status says nothing for a run that is there when the tab or a session opens", (t) => {
  const tab = status(t, shows("running", running));
  assert.deepEqual(tab.first(), [], "the tab opens");
  const other = [agentMessage(7)];
  assert.deepEqual(
    tab.then(shows("waiting", other, { id: "other" })),
    [],
    "another session opens",
  );
  assert.deepEqual(tab.then(shows("running", running)), [], "and back");
  assert.deepEqual(tab.then(undefined), [], "the tab closes");
  assert.deepEqual(tab.then(shows("running", running)), [], "and opens");
});

test("the status waits for the session's activity, so a message that waited when the tab opened is not said", (t) => {
  const failed = { status: "error", error: unexpectedError() } as const;
  const tab = status(t, { ...shows("waiting", [first]), sessions: failed });
  assert.deepEqual(tab.first(), []);
  assert.deepEqual(tab.then(shows("waiting", [first])), []);
});

test("the status waits for the read of a log that shows again, so a run from before is not said", (t) => {
  const tab = status(t, shows("idle", ended));
  assert.deepEqual(tab.first(), []);
  const held = { ...shows("idle", ended) };
  delete held.caughtUp;
  assert.deepEqual(tab.then(held), [], "the old log");
  const next = [...ended, agentMessage(5)];
  assert.deepEqual(tab.then(shows("waiting", next)), [], "the read ends");
});

test("the status says the first run of a session that this page started, once", (t) => {
  const tab = status(t, undefined, ["own"]);
  assert.deepEqual(tab.first(), []);
  assert.deepEqual(tab.then(shows("waiting", [first])), ["Working"]);
  assert.deepEqual(tab.then(undefined), [], "the tab closes");
  assert.deepEqual(tab.then(shows("running", running)), [], "and opens");
});
