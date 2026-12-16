import assert from "node:assert/strict";
import { test } from "node:test";

import type { AgentSessionEvent } from "../../../data/agent-sessions";
import { logEntries } from "../../../viewer/agent/log-model";
import type { TurnView } from "../../../viewer/agent/log-model";
import type { TurnStep } from "../../../viewer/agent/turn-steps";

/*
 * A subagent's read-only thread in the log: the events of its thread stand
 * in its parent's work, where its `subagent` event comes, under the step
 * that started it, and a subagent of a subagent stands in its parent's
 * thread the same way.
 */

const createdAt = "2026-12-11T09:00:00Z";
let sequence = 0;

/** The next event of the log, in sequence order. */
function next(fields: Record<string, unknown>): AgentSessionEvent {
  sequence += 1;
  const event: AgentSessionEvent = JSON.parse(
    JSON.stringify({ sequence, createdAt, turnId: "t1", ...fields }),
  );
  return event;
}

const turn = () =>
  next({
    kind: "turn",
    model: "claude-opus-5-5",
    effort: "high",
    messageIds: [],
  });

const tool = (
  id: string,
  state: "running" | "done",
  thread: string | null = null,
  name = "Read",
) =>
  next({
    kind: "tool",
    thread,
    tool: { id, name, kind: "read", target: `src/${id}.tsx`, state },
  });

const reply = (messageId: string, text: string, thread: string | null) =>
  next({ kind: "reply", thread, messageId, text, answers: [] });

const subagent = (
  thread: string,
  parentThread: string | null,
  description: string | null,
) => next({ kind: "subagent", thread, parentThread, description });

const ended = (thread: string | null) =>
  next({
    kind: "turn-end",
    thread,
    state: "finished",
    cause: null,
    durationMs: 1_000,
    files: [],
    omittedFileCount: 0,
    filesUnavailable: thread !== null,
    error: null,
    endReason: null,
  });

/** One step as the test reads it: a call's ID and state, a message, or a thread. */
function read(step: TurnStep): unknown {
  switch (step.kind) {
    case "call":
      return `${step.id}:${step.state}`;
    case "message":
      return step.text;
    case "thread": {
      const { id, description, reply, running } = step.thread;
      return {
        id,
        description,
        steps: step.thread.steps.map(read),
        reply,
        running,
      };
    }
  }
}

/** The log's one turn. */
function onlyTurn(events: readonly AgentSessionEvent[]): TurnView {
  const [entry, ...more] = logEntries(events, "reader");
  if (entry?.kind !== "turn" || more.length > 0) throw new Error("one turn");
  return entry.turn;
}

// Catches a thread drawn as an entry of its own, away from its step, a
// thread's events drawn as the turn's own, and a thread that keeps running
// after its end or loses its reply.
test("a subagent's thread stands in its turn's work under the step that started it, with its steps and, once it ended, its reply", () => {
  const view = onlyTurn([
    turn(),
    tool("home", "done"),
    tool("agent", "running", null, "Agent"),
    subagent("s1", null, "Check Home in light and dark"),
    tool("light", "done", "s1"),
    tool("dark", "done", "s1"),
    reply("s1-reply", "Both views keep the button.", "s1"),
    ended("s1"),
    // A later event that names the same thread changes nothing.
    subagent("s1", null, "Check again"),
    tool("agent", "done", null, "Agent"),
    reply("r1", "Done.", null),
    ended(null),
  ]);
  assert.deepEqual(view.steps.map(read), [
    "home:done",
    "agent:done",
    {
      id: "s1",
      description: "Check Home in light and dark",
      steps: ["light:done", "dark:done"],
      reply: "Both views keep the button.",
      running: false,
    },
  ]);
  assert.equal(view.reply, "Done.");
});

// Catches a nested thread drawn under the turn in place of its parent's
// thread, and a thread that folds before it ended.
test("a subagent of a subagent stands in its parent's thread, and a thread runs until its end or its turn's end", () => {
  const events = [
    turn(),
    tool("agent", "running", null, "Agent"),
    subagent("s1", null, "Check the screens"),
    tool("home", "done", "s1"),
    subagent("s2", "s1", "Check Home in dark"),
    tool("dark", "running", "s2"),
    ended("s2"),
    reply("s1-said", "Home is checked.", "s1"),
  ];
  const running = onlyTurn(events);
  assert.deepEqual(running.steps.map(read), [
    "agent:running",
    {
      id: "s1",
      description: "Check the screens",
      steps: [
        "home:done",
        {
          id: "s2",
          description: "Check Home in dark",
          steps: ["dark:running"],
          reply: undefined,
          running: false,
        },
        "Home is checked.",
      ],
      reply: undefined,
      running: true,
    },
  ]);
  const [, thread] = onlyTurn([...events, ended(null)]).steps.map(read);
  assert.deepEqual(thread, {
    id: "s1",
    description: "Check the screens",
    steps: [
      "home:done",
      {
        id: "s2",
        description: "Check Home in dark",
        steps: ["dark:running"],
        reply: undefined,
        running: false,
      },
    ],
    reply: "Home is checked.",
    running: false,
  });
});

// Catches a thread with no description dropped, or given words that are
// not the runner's.
test("a subagent with no description keeps a null description, which the thread's line names Subagent", () => {
  const [, thread] = onlyTurn([
    turn(),
    tool("agent", "running", null, "Agent"),
    subagent("s1", null, null),
    tool("home", "done", "s1"),
  ]).steps.map(read);
  assert.deepEqual(thread, {
    id: "s1",
    description: null,
    steps: ["home:done"],
    reply: undefined,
    running: true,
  });
});

// Catches the events of a thread that no `subagent` event names drawn as the
// turn's own steps, or as a thread with no line.
test("the events of a thread with no subagent event, and of a subagent whose parent thread has none, draw nothing", () => {
  const view = onlyTurn([
    turn(),
    tool("home", "done"),
    tool("orphan", "done", "lost"),
    reply("lost-reply", "Checked.", "lost"),
    subagent("s2", "lost", "Check Home in dark"),
    tool("dark", "done", "s2"),
    ended("lost"),
  ]);
  assert.deepEqual(view.steps.map(read), ["home:done"]);
  assert.equal(view.reply, undefined);
});

// Catches an ended thread that keeps its last message as a shortened step,
// with no reply, because a tool call or a nested thread came after it, and a
// reply taken from a nested thread's message.
test("an ended thread's reply is its own last message, also when a tool call or a nested thread came after it", () => {
  const [, afterCall] = onlyTurn([
    turn(),
    tool("agent", "running", null, "Agent"),
    subagent("s1", null, "Check the screens"),
    reply("s1-said", "Home is checked.", "s1"),
    tool("dark", "running", "s1"),
    ended(null),
  ]).steps.map(read);
  assert.deepEqual(afterCall, {
    id: "s1",
    description: "Check the screens",
    steps: ["dark:running"],
    reply: "Home is checked.",
    running: false,
  });
  const [, afterThread] = onlyTurn([
    turn(),
    tool("agent", "running", null, "Agent"),
    subagent("s1", null, "Check the screens"),
    reply("s1-said", "Home is checked.", "s1"),
    subagent("s2", "s1", "Check Home in dark"),
    reply("s2-said", "Dark keeps the button.", "s2"),
    ended(null),
  ]).steps.map(read);
  assert.deepEqual(afterThread, {
    id: "s1",
    description: "Check the screens",
    steps: [
      {
        id: "s2",
        description: "Check Home in dark",
        steps: [],
        reply: "Dark keeps the button.",
        running: false,
      },
    ],
    reply: "Home is checked.",
    running: false,
  });
});
