import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";

import {
  act,
  cleanup,
  fireEvent,
  screen,
  within,
} from "@testing-library/react";

import { drawOwnSession, heldApi, reduceMotion } from "./own-session";

/*
 * The Agent tab on the reader's own Codex session, in a DOM, with the tab's
 * own state and its one write: the composer and the line of a skipped login
 * name Codex, and a send that no login can run brings the no-login notice of
 * a Codex session, which offers Connect Codex alone. Expo Router resolves to the press doubles, and
 * `@mokly/ui`, which exports only its ES modules, to them; the API answers
 * through a held middleware.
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
 * The refusal of a message of a Codex session that no login can run. Mokly
 * credits serve no Codex turn, so its facts say that none are spent.
 */
function loginRequired(): Response {
  return Response.json(
    {
      error: {
        code: "failed-precondition",
        reason: "agent-login-required",
        message: "Connect a Codex login to keep going.",
        request_id: "req_codex_login",
        data: { plan: "team", creditsSpent: false, resetsAt: null },
      },
    },
    { status: 400 },
  );
}

test("a Codex session's log and composer name Codex, and a send that no login can run brings the notice that offers Connect Codex alone", async (t) => {
  reduceMotion(t);
  const held = heldApi(t);
  await drawOwnSession("codex");
  const log = screen.getByRole("region", { name: "Conversation" });
  assert.deepEqual(
    {
      failed: within(log).queryByText(/couldn’t finish this turn$/)
        ?.textContent,
      claudeField: screen.queryByRole("textbox", { name: "Message Claude" }),
    },
    { failed: "Codex couldn’t finish this turn", claudeField: null },
  );
  const field = screen.getByRole("textbox", { name: "Message Codex" });
  fireEvent.change(field, { target: { value: "Change the hero button" } });
  fireEvent.click(screen.getByTestId("agent-send"));
  await act(async () => {
    await held.arrived(1);
    held.answer(loginRequired());
    await setImmediate();
    await setImmediate();
  });
  const notice = screen.getByText("Keep going with your own Codex login");
  const box = notice.closest(".mbk-agent-notice");
  assert.ok(box instanceof HTMLElement);
  assert.deepEqual(
    {
      line: box.querySelector(".mbk-agent-notice-detail")?.textContent,
      actions: [...box.querySelectorAll("button")].map(
        (button) => button.getAttribute("aria-label") ?? button.textContent,
      ),
      composer: screen.queryByRole("textbox", { name: "Message Codex" }),
    },
    { line: undefined, actions: ["Connect Codex"], composer: null },
  );
});

test("the line of a skipped login over a Codex session's composer names the Codex login", async () => {
  const lines: (string | null)[] = [];
  for (const skipped of ["personal", "workspace"] as const) {
    await drawOwnSession("codex", skipped);
    lines.push(document.querySelector(".mbk-agent-line")?.textContent ?? null);
    cleanup();
  }
  assert.deepEqual(lines, [
    "Your Codex login stopped workingReplace",
    "This workspace’s Codex login stopped working",
  ]);
});
