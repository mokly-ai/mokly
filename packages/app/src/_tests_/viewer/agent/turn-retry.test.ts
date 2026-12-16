import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";

import { act, fireEvent, screen, within } from "@testing-library/react";

import {
  accepted,
  bodies,
  busy,
  drawOwnSession,
  fieldText,
  heldApi,
  reduceMotion,
} from "./own-session";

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

const first = {
  body: "Change the hero button",
  model: "claude-opus-5-5",
  effort: "high",
};
const second = {
  body: "Also update the footer",
  model: "claude-opus-5-5",
  effort: "high",
};

/** The log's Try again under the failed turn. */
function logTryAgain(): HTMLElement {
  const log = screen.getByRole("region", { name: "Conversation" });
  return within(log).getByRole("button", { name: "Try again" });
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

test("Send is disabled while the field is blank, empty or only white space, and no kept message can be sent again", async (t) => {
  heldApi(t);
  await drawOwnSession();
  const send = screen.getByTestId("agent-send");
  /** Send's name, and whether it is disabled, for the field's text now. */
  const state = () => ({
    send: send.getAttribute("aria-label"),
    disabled: send.getAttribute("aria-disabled") === "true",
  });
  const blank = { send: "Send", disabled: true };
  assert.deepEqual(state(), blank, "empty");
  write(" \n\t ");
  assert.deepEqual(state(), blank, "only white space");
  write("Change the hero button");
  assert.deepEqual(state(), { send: "Send", disabled: false }, "words");
  write("");
  assert.deepEqual(state(), blank, "emptied");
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
  const own = {
    body: "Keep my own words",
    model: "claude-opus-5-5",
    effort: "high",
  };
  assert.deepEqual(await bodies(held.requests), [own, own]);
});
