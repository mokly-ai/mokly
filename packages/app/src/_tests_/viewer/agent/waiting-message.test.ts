import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

import { cleanup, screen } from "@testing-library/react";

import type {
  AgentSession,
  AgentSessionEvent,
} from "../../../data/agent-sessions";
import { agentMessage } from "../../data/agent-fixtures";

import { failedTurn } from "./failed-turn-fixture";
import { drawOwnSession, reduceMotion } from "./own-session";

/*
 * Working at the foot of the log while a message waits for its turn, as the
 * session's activity says. Expo Router resolves to the press doubles, and
 * `@mokly/ui`, which exports only its ES modules, to them.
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

/** How often the tab says Working with `activity` and `events`. */
async function working(
  activity: AgentSession["activity"],
  events: AgentSessionEvent[],
): Promise<number> {
  await drawOwnSession(activity, events);
  const lines = screen.queryAllByText("Working");
  // Only the tab's status announces the work, never the line and its time.
  assert.ok(!lines.some((line) => line.closest("[role=status]")));
  cleanup();
  return lines.length;
}

test("the log says Working once while a message waits, and not after the turn that took it", async (t) => {
  reduceMotion(t);
  const first = agentMessage(1);
  const ended = failedTurn("agent_failed");
  const end = ended.findIndex((event) => event.kind === "turn-end");
  const steered = [
    ...ended.slice(0, end),
    agentMessage(98),
    ...ended.slice(end),
  ];
  assert.equal(await working("waiting", [first]), 1, "a waiting message");
  assert.equal(
    await working("running", [first]),
    1,
    "a turn whose events have not come",
  );
  assert.equal(await working("idle", steered), 0, "a turn that took a message");
  assert.equal(
    await working("waiting", steered),
    1,
    "a steering message that waits again",
  );
});
