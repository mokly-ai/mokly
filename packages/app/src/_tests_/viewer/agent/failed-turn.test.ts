import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { createElement } from "react";

import type { SessionAgent } from "../../../data/agent-sessions";

import { failedTurn, reader, runnerError } from "./failed-turn-fixture";

/*
 * A failed turn in the log of the reader's own session, in a DOM: its line
 * stays, with its error's message in a closed Details, and Try again, which
 * sends every message that started the turn again, oldest first, stands only
 * where a new message can help and each of those messages is in the log.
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

/**
 * Draw the log of the failed turn in a session of `agent`, press its Try
 * again if it offers one, and say what its end draws and what the press sends.
 */
async function failure(
  code: string | null,
  messageIds?: string[],
  agent: SessionAgent = "claude",
) {
  const { SessionLog } = await import("../../../viewer/agent/log");
  const resent: (readonly string[])[] = [];
  render(
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(SessionLog, {
        agent,
        events: failedTurn(code, messageIds),
        readerId: reader.id,
        onRetry: (messages: readonly string[]) => resent.push(messages),
      }),
    }),
  );
  const end = screen.getByRole("alert");
  const tryAgain = within(end).queryByRole("button", { name: "Try again" });
  if (tryAgain) fireEvent.click(tryAgain);
  const details = within(end).queryByRole("group");
  const drawn = {
    line: within(end).queryByText("Claude couldn’t finish this turn") !== null,
    codexLine:
      within(end).queryByText("Codex couldn’t finish this turn") !== null,
    details: details && {
      open: details.hasAttribute("open"),
      text: details.textContent,
    },
    resent,
  };
  cleanup();
  return drawn;
}

/** Both messages of the turn, oldest first, as one press sends them. */
const both = ["Change the hero button", "Also update the footer"];
/** The runner's message in the closed Details under the line. */
const closedDetails = { open: false, text: "Details" + runnerError };

test("a failed turn keeps its line, shows its error's message in a closed Details, and offers Try again, which sends both of its messages oldest first, only where a new message can help", async () => {
  const cases: [string | null, Awaited<ReturnType<typeof failure>>][] = [
    [null, { line: true, codexLine: false, details: null, resent: [both] }],
    [
      "end-refused",
      { line: true, codexLine: false, details: closedDetails, resent: [both] },
    ],
    [
      "agent_failed",
      { line: true, codexLine: false, details: closedDetails, resent: [both] },
    ],
    [
      "login-required",
      { line: true, codexLine: false, details: closedDetails, resent: [] },
    ],
    [
      "permission-denied",
      { line: true, codexLine: false, details: closedDetails, resent: [] },
    ],
    [
      "plan-required",
      { line: true, codexLine: false, details: closedDetails, resent: [] },
    ],
  ];
  for (const [code, drawn] of cases)
    assert.deepEqual(await failure(code), drawn, "error code " + String(code));
});

test("a failed turn offers no Try again while a message that started it is not in the log", async () => {
  assert.deepEqual(await failure("agent_failed", ["m1", "gone"]), {
    line: true,
    codexLine: false,
    details: closedDetails,
    resent: [],
  });
});

test("a failed turn of a Codex session names Codex in its line", async () => {
  assert.deepEqual(await failure("agent_failed", undefined, "codex"), {
    line: false,
    codexLine: true,
    details: closedDetails,
    resent: [both],
  });
});
