import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { cleanup, render, screen } from "@testing-library/react";
import { createElement } from "react";

import type { AgentSessionEvent } from "../../../data/agent-sessions";

/*
 * A failed turn in the log of the reader's own session, in a DOM: its line
 * stays, and Try again, which sends its message again, stands only where a
 * new message can help. Expo Router resolves to the press doubles, and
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

const createdAt = "2026-12-09T12:00:00Z";
const reader = { id: "reader", name: "Jo" };

/** The reader's message and a turn of it that failed with `code`, if any. */
function failedTurn(code: string | null): AgentSessionEvent[] {
  return [
    {
      kind: "message",
      sequence: 1,
      createdAt,
      actor: reader,
      messageId: "m1",
      body: "Make the hero primary",
    },
    {
      kind: "turn",
      sequence: 2,
      createdAt,
      turnId: "t1",
      model: "opus",
      effort: "high",
      messageIds: ["m1"],
    },
    {
      kind: "turn-end",
      sequence: 3,
      createdAt,
      turnId: "t1",
      thread: null,
      state: "failed",
      cause: null,
      durationMs: 4_000,
      files: [],
      omittedFileCount: 0,
      filesUnavailable: true,
      error: code === null ? null : { code, message: "The runner's words." },
      endReason: null,
    },
  ];
}

/** Draw the log of one failed turn, and say what its end offers. */
async function failure(code: string | null) {
  const { SessionLog } = await import("../../../viewer/agent/log");
  const resent: string[] = [];
  render(
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(SessionLog, {
        events: failedTurn(code),
        readerId: reader.id,
        onRetry: (message: string) => resent.push(message),
      }),
    }),
  );
  const offered = {
    line: screen.queryByText("Claude couldn’t finish this turn") !== null,
    tryAgain: screen.queryByRole("button", { name: "Try again" }) !== null,
  };
  cleanup();
  return offered;
}

test("a failed turn keeps its line and offers Try again only where a new message can help", async () => {
  const cases: [string | null, boolean][] = [
    [null, true],
    ["end-refused", true],
    ["runner-error", true],
    ["login-required", false],
    ["permission-denied", false],
    ["plan-required", false],
  ];
  for (const [code, tryAgain] of cases)
    assert.deepEqual(
      await failure(code),
      { line: true, tryAgain },
      "error code " + String(code),
    );
});
