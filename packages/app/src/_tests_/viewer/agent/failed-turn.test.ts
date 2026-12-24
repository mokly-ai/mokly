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

import type { SentMessage } from "../../../viewer/agent/message-context";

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
 * Draw the log of the failed turn, press its Try again if it offers one, and
 * say what its end draws and what the press sends.
 */
async function failure(code: string | null, messageIds?: string[]) {
  const { SessionLog } = await import("../../../viewer/agent/log");
  const resent: (readonly SentMessage[])[] = [];
  render(
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(SessionLog, {
        events: failedTurn(code, messageIds),
        readerId: reader.id,
        onRetry: (messages: readonly SentMessage[]) => resent.push(messages),
      }),
    }),
  );
  const end = screen.getByRole("alert");
  const tryAgain = within(end).queryByRole("button", { name: "Try again" });
  if (tryAgain) fireEvent.click(tryAgain);
  const details = within(end).queryByRole("group");
  const drawn = {
    line: within(end).queryByText("Claude couldn’t finish this turn") !== null,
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
const both = [
  { body: "Change the hero button", context: null },
  { body: "Also update the footer", context: null },
];
/** The runner's message in the closed Details under the line. */
const closedDetails = { open: false, text: "Details" + runnerError };

test("a failed turn keeps its line, shows its error's message in a closed Details, and offers Try again, which sends both of its messages oldest first, only where a new message can help", async () => {
  const cases: [string | null, Awaited<ReturnType<typeof failure>>][] = [
    [null, { line: true, details: null, resent: [both] }],
    ["end-refused", { line: true, details: closedDetails, resent: [both] }],
    ["agent_failed", { line: true, details: closedDetails, resent: [both] }],
    ["login-required", { line: true, details: closedDetails, resent: [] }],
    ["permission-denied", { line: true, details: closedDetails, resent: [] }],
    ["plan-required", { line: true, details: closedDetails, resent: [] }],
  ];
  for (const [code, drawn] of cases)
    assert.deepEqual(await failure(code), drawn, "error code " + String(code));
});

test("a failed turn offers no Try again while a message that started it is not in the log", async () => {
  assert.deepEqual(await failure("agent_failed", ["m1", "gone"]), {
    line: true,
    details: closedDetails,
    resent: [],
  });
});
