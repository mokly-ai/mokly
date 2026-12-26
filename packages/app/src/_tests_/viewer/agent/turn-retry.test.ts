import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";

import { act, fireEvent, screen, within } from "@testing-library/react";

import { ConfigurationProvider } from "../../../data/configuration-provider";

import { failedTurn } from "./failed-turn-fixture";
import {
  accepted,
  bodies,
  busy,
  drawOwnSession,
  fieldText,
  heldApi,
  reduceMotion,
  refused,
} from "./own-session";
import type { OwnSession } from "./own-session";

/*
 * Try again under a failed turn of the reader's own session, in a DOM, with
 * the tab's own state and its one write: it sends each message that started
 * the turn again, oldest first, and a refused retry stands at the composer,
 * whose Try again goes on with it also with a blank field. With no kept
 * message to send again, a blank field disables Send. Expo Router resolves to
 * the press doubles, and `@mokly/ui`, which exports only its ES modules, to
 * them; the API answers through a held middleware.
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

const first = { body: "Change the hero button", model: "opus", effort: "high" };
const second = {
  body: "Also update the footer",
  model: "opus",
  effort: "high",
};

/** The log's Try again under the failed turn. */
function logTryAgain(): HTMLElement {
  const log = screen.getByRole("region", { name: "Conversation" });
  return within(log).getByRole("button", { name: "Try again" });
}

/** The name of the composer's Send, and whether it is disabled. */
function composerSend(): { send: string | null; disabled: boolean } {
  const send = screen.getByTestId("agent-send");
  return {
    send: send.getAttribute("aria-label"),
    disabled: send.getAttribute("aria-disabled") === "true",
  };
}

/** Write the reader's own words in the composer's field. */
function write(words: string): void {
  fireEvent.change(screen.getByRole("textbox", { name: "Message Claude" }), {
    target: { value: words },
  });
}

test("Try again sends each message that started the turn, oldest first, one after the other, and after a refusal the composer's Try again sends the refused message and those after it", async (t) => {
  reduceMotion(t);
  const held = heldApi(t);
  await drawOwnSession();
  fireEvent.click(logTryAgain());
  // The second message waits for the answer to the first.
  assert.equal(held.requests.length, 1);
  await act(async () => {
    held.answer(accepted(5));
    await held.arrived(2);
  });
  assert.equal(held.requests.length, 2);
  await act(async () => {
    held.answer(busy());
    await setImmediate();
    await setImmediate();
  });

  // The refusal stands at the composer, whose Try again needs no text.
  const send = screen.getByTestId("agent-send");
  assert.deepEqual(
    {
      cause: screen
        .getAllByRole("alert")
        .map((alert) => alert.textContent)
        .find((words) => words?.startsWith("Mokly")),
      field: fieldText(),
      send: send.getAttribute("aria-label"),
      disabled: send.getAttribute("aria-disabled"),
    },
    {
      cause: "Mokly is busy. Try again in a moment.",
      field: "",
      send: "Try again",
      disabled: null,
    },
  );
  // The reader's own words stay in the field, and Try again sends the
  // refused message alone, because the first one went.
  write("Keep my own words");
  fireEvent.click(send);
  await act(async () => {
    held.answer(accepted(6));
    await setImmediate();
    await setImmediate();
  });
  assert.deepEqual(
    {
      bodies: await bodies(held.requests),
      field: fieldText(),
      send: send.getAttribute("aria-label"),
    },
    {
      bodies: [first, second, second],
      field: "Keep my own words",
      send: "Send",
    },
  );
});

// Catches a rest that only a standing refusal of the composer offers, which
// leaves the reader the log's Try again, and that sends the first message a
// second time.
for (const [stop, reason, goOn] of [
  [
    "no login could run its second message, and the settings closed over the notice",
    "agent-login-required",
    (around) => around.settingsClosed(),
  ],
  [
    "the sandbox time ran out, and the project read finds time again",
    "agent-minutes-spent",
    (around) => around.timeBack(),
  ],
  [
    "the operator paused agent messages and opened them again",
    "agent-messages-paused",
    (around) => {
      around.pause(true);
      assert.equal(composerSend().disabled, true, "while messages are paused");
      around.pause(false);
    },
  ],
] as const satisfies readonly [
  string,
  Parameters<typeof refused>[0],
  (around: OwnSession) => void,
][])
  test(`after ${stop}, the composer's Try again sends the unsent rest of the failed turn once and keeps the field's text`, async (t) => {
    reduceMotion(t);
    const held = heldApi(t);
    const around = await drawOwnSession(
      "idle",
      failedTurn("agent_failed"),
      ConfigurationProvider,
    );
    fireEvent.click(logTryAgain());
    await act(async () => {
      held.answer(accepted(5));
      await held.arrived(2);
    });
    await act(async () => {
      held.answer(refused(reason));
      await setImmediate();
      await setImmediate();
    });
    goOn(around);
    const again = { send: "Try again", disabled: false };
    assert.deepEqual(composerSend(), again, "with an empty field");
    write("Keep my own words");
    fireEvent.click(screen.getByTestId("agent-send"));
    await act(async () => {
      held.answer(accepted(6));
      await setImmediate();
      await setImmediate();
    });
    assert.deepEqual(
      {
        bodies: await bodies(held.requests),
        field: fieldText(),
        send: composerSend(),
      },
      {
        bodies: [first, second, second],
        field: "Keep my own words",
        send: { send: "Send", disabled: false },
      },
    );
  });

// Catches a rest that Try again offers although Mokly refuses it each time,
// and one that comes back after the session sent another message.
test("after a refusal that the same message meets again, Send sends the field's own text, and the rest of the failed turn is gone", async (t) => {
  reduceMotion(t);
  const held = heldApi(t);
  await drawOwnSession();
  fireEvent.click(logTryAgain());
  await act(async () => {
    held.answer(accepted(5));
    await held.arrived(2);
  });
  await act(async () => {
    held.answer(refused("permission-denied"));
    await setImmediate();
    await setImmediate();
  });
  assert.deepEqual(composerSend(), { send: "Send", disabled: true });
  write("Keep my own words");
  fireEvent.click(screen.getByTestId("agent-send"));
  await act(async () => {
    held.answer(accepted(6));
    await setImmediate();
    await setImmediate();
  });
  const own = { body: "Keep my own words", model: "opus", effort: "high" };
  assert.deepEqual(await bodies(held.requests), [first, second, own]);
  assert.deepEqual(composerSend(), { send: "Send", disabled: true });
});

test("Send is disabled while the field is blank, empty or only white space, and no kept message can be sent again", async (t) => {
  heldApi(t);
  await drawOwnSession();
  const blank = { send: "Send", disabled: true };
  assert.deepEqual(composerSend(), blank, "empty");
  write(" \n\t ");
  assert.deepEqual(composerSend(), blank, "only white space");
  write("Change the hero button");
  assert.deepEqual(composerSend(), { send: "Send", disabled: false }, "words");
  write("");
  assert.deepEqual(composerSend(), blank, "emptied");
});

test("a press of Try again while the composer's message is on its way sends nothing, so that message's refusal keeps the field's text for the composer's Try again", async (t) => {
  reduceMotion(t);
  const held = heldApi(t);
  await drawOwnSession();
  write("Keep my own words");
  const send = screen.getByTestId("agent-send");
  fireEvent.click(send);
  fireEvent.click(logTryAgain());
  assert.equal(held.requests.length, 1);
  await act(async () => {
    held.answer(busy());
    await setImmediate();
    await setImmediate();
  });
  fireEvent.click(send);
  await act(async () => {
    held.answer(accepted(5));
    await setImmediate();
    await setImmediate();
  });
  const own = { body: "Keep my own words", model: "opus", effort: "high" };
  assert.deepEqual(await bodies(held.requests), [own, own]);
});
