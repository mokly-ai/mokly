import assert from "node:assert/strict";
import { test } from "node:test";

import type {
  AgentSessionEvent,
  AgentToolKind,
  AgentToolState,
} from "../../../data/agent-sessions";
import {
  logEntries,
  turnTime,
  waitingSince,
} from "../../../viewer/agent/log-model";
import { replyBlocks } from "../../../viewer/agent/reply-blocks";
import { stepVerb } from "../../../viewer/agent/steps";

const createdAt = "2026-12-09T12:00:00Z";

/**
 * A stored event of a kind that this build does not know, as a newer server
 * stores it. The follow keeps such an event, so the test builds it as parsed
 * JSON does.
 */
function stored(fields: Record<string, unknown>): AgentSessionEvent {
  const parsed: AgentSessionEvent = JSON.parse(
    JSON.stringify({ createdAt, ...fields }),
  );
  return parsed;
}

const message = (sequence: number, actor = "reader"): AgentSessionEvent => ({
  kind: "message",
  sequence,
  createdAt,
  actor: { id: actor, name: actor === "reader" ? "Jo" : "Alex" },
  messageId: `m${sequence}`,
  body: `Message ${sequence}`,
  attachments: [],
  context: null,
});

const started = (sequence: number): AgentSessionEvent => ({
  kind: "turn",
  sequence,
  createdAt,
  turnId: "t1",
  model: "opus",
  effort: "high",
  messageIds: ["m1"],
});

const tool = (
  sequence: number,
  id: string,
  kind: AgentToolKind,
  state: AgentToolState,
  thread: string | null = null,
): AgentSessionEvent => ({
  kind: "tool",
  sequence,
  createdAt,
  turnId: "t1",
  thread,
  tool: { id, name: "Read", kind, target: `src/${id}.tsx`, state },
});

const text = (
  sequence: number,
  messageId: string,
  words: string,
): AgentSessionEvent => ({
  kind: "text",
  sequence,
  createdAt,
  turnId: "t1",
  thread: null,
  messageId,
  text: words,
});

test("the log draws each member's message, each sandbox end and each turn in order", () => {
  const entries = logEntries(
    [
      message(1),
      started(2),
      message(3, "alex"),
      { kind: "sandbox", sequence: 4, createdAt, cause: "lost" },
      {
        kind: "stop",
        sequence: 5,
        createdAt,
        actor: { id: "reader", name: "Jo" },
      },
      stored({ kind: "future-kind", sequence: 6 }),
    ],
    "reader",
  );
  assert.deepEqual(
    entries.map((entry) => [entry.kind, entry.key]),
    [
      ["prompt", "1"],
      ["turn", "turn-t1"],
      ["prompt", "3"],
      ["sandbox", "4"],
    ],
  );
  const [first, , third] = entries;
  assert.equal(first?.kind === "prompt" && first.who, "you");
  assert.deepEqual(third?.kind === "prompt" && third.who, { name: "Alex" });
});

test("a running turn folds its steps, keeps what Claude said first above them and streams its reply", () => {
  const [, turn] = logEntries(
    [
      message(1),
      started(2),
      text(3, "said", "I’ll find the button "),
      text(4, "said", "first."),
      tool(5, "home", "read", "running"),
      tool(6, "home", "read", "done"),
      tool(7, "hero", "edit", "running"),
      text(8, "reply", "Done so"),
      // A subagent's own thread draws nothing in the session's log.
      tool(9, "x", "read", "done", "child"),
    ],
    "reader",
  );
  assert.equal(turn?.kind, "turn");
  if (turn?.kind !== "turn") return;
  assert.deepEqual(turn.turn.lead, ["I’ll find the button first."]);
  assert.deepEqual(
    turn.turn.steps.map((step) =>
      step.kind === "call"
        ? `${step.id}:${step.state}`
        : step.kind === "message"
          ? step.text
          : step.thread.id,
    ),
    ["home:done", "hero:running"],
  );
  assert.equal(turn.turn.reply, "Done so");
  assert.deepEqual(turn.turn.messages, [{ body: "Message 1", context: null }]);
  assert.equal(turn.turn.startedAt, createdAt);
  assert.equal(turn.turn.end, undefined);
});

test("an ended turn folds every step but its last message, which is its reply, and ends with the event's files as the event gives them", () => {
  const file = {
    path: "src/home.tsx",
    previousPath: null,
    change: "modified" as const,
    added: 2,
    removed: 1,
  };
  const [turn] = logEntries(
    [
      text(1, "said", "First."),
      tool(2, "home", "edit", "done"),
      text(3, "reply", "Partial"),
      {
        kind: "reply",
        sequence: 4,
        createdAt,
        turnId: "t1",
        thread: null,
        messageId: "reply",
        text: "Done.",
        answers: ["m1"],
      },
      {
        kind: "turn-end",
        sequence: 5,
        createdAt,
        turnId: "t1",
        thread: null,
        state: "finished",
        cause: null,
        durationMs: 108_000,
        files: [file],
        omittedFileCount: 0,
        filesUnavailable: false,
        error: null,
        endReason: null,
      },
    ],
    "reader",
  );
  if (turn?.kind !== "turn") throw new Error("a turn");
  assert.deepEqual(turn.turn.lead, []);
  assert.deepEqual(
    turn.turn.steps.map((step) =>
      step.kind === "call"
        ? step.id
        : step.kind === "message"
          ? step.text
          : step.thread.id,
    ),
    ["First.", "home"],
  );
  assert.equal(turn.turn.reply, "Done.");
  assert.deepEqual(turn.turn.end, {
    state: "finished",
    cause: null,
    durationMs: 108_000,
    files: [file],
    error: null,
  });
});

test("a turn's time, a step's verb and a reply's blocks read as the log shows them", () => {
  assert.equal(turnTime(24_900), "24s");
  assert.equal(turnTime(108_000), "1m 48s");
  assert.equal(turnTime(7_500_000), "2h 5m");
  assert.equal(turnTime(-5), "0s");
  const call = {
    kind: "call" as const,
    id: "a",
    name: "mokly_view",
    target: "home",
    tool: "edit" as const,
    state: "running" as const,
  };
  assert.equal(stepVerb(call), "Editing");
  assert.equal(stepVerb({ ...call, state: "done" }), "Edited");
  assert.equal(stepVerb({ ...call, tool: "other" }), "mokly_view");
  assert.deepEqual(replyBlocks("Done. Widened `.hero`.\n\n- One\n- Two `x`"), [
    { kind: "paragraph", parts: ["Done. Widened ", { code: ".hero" }, "."] },
    { kind: "list", items: [["One"], ["Two ", { code: "x" }]] },
  ]);
});

test("the running time counts from the oldest message that waits, and goes on in its turn", () => {
  const at = (
    event: AgentSessionEvent,
    seconds: number,
  ): AgentSessionEvent => ({
    ...event,
    createdAt: `2026-12-09T12:00:0${seconds}Z`,
  });
  const first = at(message(1), 1);
  const turn = at(started(3), 3);
  const end = at(
    stored({ kind: "turn-end", sequence: 5, turnId: "t1", thread: null }),
    5,
  );
  const stop = stored({ kind: "stop", sequence: 5 });
  const cases: [string, AgentSessionEvent[], string | undefined][] = [
    ["no message", [], undefined],
    ["two messages", [first, at(message(2), 2)], first.createdAt],
    ["a running turn", [first, turn], undefined],
    ["a message that steers", [first, turn, at(message(4), 4)], undefined],
    ["an ended turn", [first, turn, end], undefined],
    [
      "a steering message that waits again",
      [first, turn, at(message(4), 4), end],
      "2026-12-09T12:00:04Z",
    ],
    [
      "a new message after a steered turn",
      [first, turn, at(message(4), 4), end, at(message(6), 6)],
      "2026-12-09T12:00:06Z",
    ],
    ["a stopped message", [first, stop], undefined],
  ];
  for (const [name, events, since] of cases)
    assert.equal(waitingSince(events), since, name);

  const [, entry] = logEntries([first, turn], "reader");
  assert.equal(entry?.kind === "turn" && entry.turn.startedAt, first.createdAt);
});
