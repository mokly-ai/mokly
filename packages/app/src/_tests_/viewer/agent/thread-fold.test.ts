import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { act, render, screen, within } from "@testing-library/react";
import { createElement } from "react";

import type { AgentSessionEvent } from "../../../data/agent-sessions";

/*
 * A subagent's thread in the log of a session, in a DOM, as the drawings of
 * `agent/subagent` draw it: a fold of its own in its turn's work, under the
 * step that started it, whose line names the subagent and counts its steps,
 * open while it runs and folded once it ended until the reader opens it.
 * Expo Router resolves to the press doubles, and `@mokly/ui`, which exports
 * only its ES modules, to them.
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

const createdAt = "2026-12-11T09:00:00Z";
const description = "Check Home in light and dark";

/**
 * The events of a turn whose work started a subagent, in sequence order.
 * What Claude said before its first step stands over the work while the turn
 * runs, and joins the work's steps when the turn ends, which moves the
 * thread to another place in the work's list.
 */
function events(...kinds: ("ended" | "turn-ended")[]): AgentSessionEvent[] {
  const fields: Record<string, unknown>[] = [
    { kind: "turn", model: "claude-opus-5-5", effort: "high", messageIds: [] },
    { kind: "text", thread: null, messageId: "said", text: "I’ll check Home." },
    tool("home", "Read", "read", "src/home.tsx", null),
    tool("agent", "Agent", "run", "Agent", null),
    { kind: "subagent", thread: "s1", parentThread: null, description },
    tool("light", "Render", "computer", "home · Light", "s1"),
    tool("dark", "Render", "computer", "home · Dark", "s1"),
    tool("phone", "Render", "computer", "home · Phone", "s1"),
  ];
  if (kinds.includes("ended"))
    fields.push(
      {
        kind: "reply",
        thread: "s1",
        messageId: "s1-r",
        text: "Both match.",
        answers: [],
      },
      end("s1"),
    );
  if (kinds.includes("turn-ended"))
    fields.push(
      {
        kind: "reply",
        thread: null,
        messageId: "r1",
        text: "Done.",
        answers: [],
      },
      end(null),
    );
  return fields.map((field, index) =>
    JSON.parse(
      JSON.stringify({
        sequence: index + 1,
        createdAt,
        turnId: "t1",
        ...field,
      }),
    ),
  );
}

function tool(
  id: string,
  name: string,
  kind: string,
  target: string,
  thread: string | null,
) {
  return {
    kind: "tool",
    thread,
    tool: { id, name, kind, target, state: "done" },
  };
}

function end(thread: string | null) {
  return {
    kind: "turn-end",
    thread,
    state: "finished",
    cause: null,
    durationMs: 126_000,
    files: [],
    omittedFileCount: 0,
    filesUnavailable: false,
    error: null,
    endReason: null,
  };
}

/** The log of the session's events. */
async function log(input: AgentSessionEvent[]) {
  const { SessionLog } = await import("../../../viewer/agent/log");
  return createElement(SharedUiThemeProvider, {
    theme: paletteUiTheme("light"),
    children: createElement(SessionLog, {
      agent: "claude",
      events: input,
      readerId: "reader",
      onRetry: undefined,
    }),
  });
}

/**
 * The reader opens or folds a fold, as the window reports it: the fold's
 * `open` changes, and it reports a toggle.
 */
function press(fold: HTMLElement, open: boolean): void {
  act(() => {
    fold.toggleAttribute("open", open);
  });
}

/** The two folds: the turn's work, and the subagent's thread in it. */
function folds() {
  const region = screen.getByRole("region", { name: "Conversation" });
  // A fold inside a folded one counts too: each test reads `open` itself.
  const groups = within(region).getAllByRole("group", { hidden: true });
  assert.equal(groups.length, 2, "two folds");
  const [work, thread] = groups;
  if (!work || !thread) throw new Error("two folds");
  const line = (fold: HTMLElement) => fold.querySelector("summary");
  return { work, thread, line };
}

// Catches a thread away from the step that started it, a line that drops the
// description or the count, steps of the thread counted in the turn's line,
// and an ended thread drawn open.
test("an ended subagent's thread stands folded under Ran Agent in the turn's work, named by its description with the count of its steps, and opens on a press", async () => {
  render(await log(events("ended", "turn-ended")));
  const { work, thread, line } = folds();
  assert.equal(line(work)?.textContent, "2 tool calls, 1 message");
  assert.equal(work.hasAttribute("open"), false, "the ended work");
  press(work, true);
  assert.equal(
    thread.closest("li")?.previousElementSibling?.textContent,
    "RanAgent",
  );
  assert.equal(
    line(thread)?.textContent,
    "Subagent: " + description + ", 3 tool calls",
  );
  assert.equal(thread.hasAttribute("open"), false, "the ended thread");
  press(thread, true);
  assert.equal(thread.hasAttribute("open"), true, "the reader's open");
  const items = [...(thread.querySelector("ul")?.children ?? [])];
  assert.deepEqual(
    items.map((item) => item.textContent),
    [
      "Viewedhome · Light",
      "Viewedhome · Dark",
      "Viewedhome · Phone",
      "Claude: Both match.",
    ],
  );
});

// Catches a fold that takes the open of its own start for the reader's
// choice, and so stays open after its work ended, and a reader's open that
// the next answer of the log takes back.
test("the work and the thread are open while they run, fold when they end, and keep the reader's own open", async () => {
  const { rerender } = render(await log(events()));
  const first = folds();
  assert.equal(first.work.hasAttribute("open"), true, "the running work");
  assert.equal(first.thread.hasAttribute("open"), true, "the running thread");
  rerender(await log(events("ended")));
  const ended = folds();
  assert.equal(ended.thread.hasAttribute("open"), false, "the ended thread");
  assert.equal(ended.work.hasAttribute("open"), true, "the running work");
  // The reader opens the ended thread again, and the turn then ends.
  press(ended.thread, true);
  rerender(await log(events("ended", "turn-ended")));
  const done = folds();
  assert.equal(done.work.hasAttribute("open"), false, "the ended work");
  assert.equal(done.thread.hasAttribute("open"), true, "the reader's open");
});
