import assert from "node:assert/strict";
import { test } from "node:test";

import type { SettledAgentLog } from "../../../data/agent-follow-state";
import type {
  AgentSession,
  AgentSessionEvent,
} from "../../../data/agent-sessions";
import { workingStarts } from "../../../viewer/agent/working-starts";
import {
  agentBranch,
  agentMessage,
  agentSession,
} from "../../data/agent-fixtures";

import { failedTurn } from "./failed-turn-fixture";

/*
 * Which complete reads of the shown log a screen reader hears as a start of
 * work, in the orders in which reads, writes and openings can come.
 */

const [, , turnEvent, endEvent] = failedTurn(null) as [
  AgentSessionEvent,
  AgentSessionEvent,
  Extract<AgentSessionEvent, { kind: "turn" }>,
  Extract<AgentSessionEvent, { kind: "turn-end" }>,
];
const message = agentMessage;
const turn = (sequence: number, ...messages: number[]): AgentSessionEvent => ({
  ...turnEvent,
  sequence,
  turnId: `turn-${sequence}`,
  messageIds: messages.map((one) => `message-${one}`),
});
const end = (sequence: number): AgentSessionEvent => ({
  ...endEvent,
  sequence,
});
const stop = (sequence: number): AgentSessionEvent => ({
  kind: "stop",
  sequence,
  createdAt: turnEvent.createdAt,
  actor: { id: "reader", name: "Jo" },
});

/** One complete read, whose activity is of the log's last event by default. */
function read(
  activity: AgentSession["activity"],
  events: AgentSessionEvent[],
  lastSequence = events.at(-1)?.sequence ?? 0,
): SettledAgentLog {
  return { session: agentSession({ activity, lastSequence }), events };
}

/** The starts of a tab that opened on `first`. */
function openedOn(first: SettledAgentLog) {
  const starts = workingStarts();
  starts.open(undefined);
  assert.equal(starts.read(first), false, "the opening");
  return starts;
}

test("waiting messages and the turn that takes them are one start, and later work is another", () => {
  const starts = openedOn(read("idle", []));
  assert.equal(starts.read(read("waiting", [message(1)])), true);
  const both = [message(1), message(2)];
  assert.equal(starts.read(read("waiting", both)), false, "a second message");
  assert.equal(starts.read(read("running", both)), false, "a turn starts");
  const running = [...both, turn(3, 1, 2)];
  assert.equal(
    starts.read(read("running", running)),
    false,
    "the turn's event",
  );
  const ended = [...running, end(4)];
  assert.equal(starts.read(read("idle", ended)), false, "the turn ends");
  assert.equal(
    starts.read(read("running", [...ended, message(5), turn(6, 5)])),
    true,
    "a turn whose message no read saw wait",
  );
});

test("a steering message is a start only when it waits again after its turn", () => {
  const events = [message(1), turn(2, 1), message(3)];
  const starts = openedOn(read("idle", []));
  assert.equal(starts.read(read("running", events)), true);
  const ended = [...events, end(4)];
  // The log has the end, and the session list is from before it.
  assert.equal(
    starts.read(read("running", ended, 3)),
    false,
    "an old activity",
  );
  assert.equal(starts.read(read("idle", ended)), false, "a consumed message");
  const again = openedOn(read("running", events));
  assert.equal(again.read(read("waiting", ended)), true, "it waits again");
  assert.equal(again.read(read("running", [...ended, turn(5, 3)])), false);
});

test("the messages behind a stopping turn and the turn that takes them are one start", () => {
  const stopping = [message(1), turn(2, 1), stop(3)];
  const starts = openedOn(read("running", stopping));
  const waiting = [...stopping, message(4), message(5), end(6)];
  assert.equal(starts.read(read("waiting", waiting)), true);
  assert.equal(
    starts.read(read("running", [...waiting, turn(7, 4, 5)])),
    false,
  );
});

test("work that was there at an opening is no start, but the reader's message since the opening is one", () => {
  const starts = openedOn(read("running", [message(1), turn(2, 1)]));
  starts.wrote({ kind: "message", sessionId: "session-1", event: message(3) });
  starts.open(undefined);
  const waiting = [message(1), turn(2, 1), end(4), message(5)];
  assert.equal(starts.read(read("waiting", waiting)), false, "a reopened tab");

  starts.open(undefined);
  starts.wrote({ kind: "message", sessionId: "session-1", event: message(7) });
  const own = [...waiting, turn(6, 5), end(8), message(7), turn(9, 7)];
  assert.equal(starts.read(read("running", own)), true, "the reader's own");
  assert.equal(starts.read(read("running", own)), false, "once");
});

test("a read from before the tab mounts again does not count as its first read", () => {
  const held = read("idle", []);
  const starts = openedOn(held);
  starts.open(held);
  assert.equal(starts.read(held), false);
  assert.equal(starts.read(read("waiting", [message(1)])), false);
});

test("the first work of each session that this page started is a start, and its later work is not", () => {
  const starts = workingStarts();
  const [one, two, three] = ["one", "two", "three"].map((id) =>
    agentSession({ id, activity: "running", lastSequence: 2 }),
  ) as [AgentSession, AgentSession, AgentSession];
  starts.wrote({ kind: "session", session: one });
  starts.wrote({ kind: "session", session: two });
  starts.wrote({
    kind: "start",
    answer: { branch: agentBranch(), session: three },
  });
  const events = [message(1), turn(2, 1)];
  for (const session of [three, one]) {
    starts.open(undefined);
    assert.equal(starts.read({ session, events }), true, session.id);
    starts.open(undefined);
    assert.equal(starts.read({ session, events }), false, "it opens again");
  }
  starts.open(undefined);
  const later = [...events, end(3), message(4), turn(5, 4)];
  assert.equal(starts.read({ session: two, events: later }), false);
});
