import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";

import { act, fireEvent, screen } from "@testing-library/react";

import {
  accepted,
  bodies,
  drawOwnSession,
  heldApi,
  reduceMotion,
} from "./own-session";

/*
 * The composer's model menu takes only the keys of its own controls: with
 * the menu open and the focus in the message field, Space stays the field's
 * and Enter sends the message, and no key picks a row of the menu. Expo
 * Router resolves to the press doubles, and `@mokly/ui`, which exports only
 * its ES modules, to them; the API answers through a held middleware.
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

/** The name of the model menu's face, which says the place's choice. */
function face(): string | null | undefined {
  return screen
    .queryByRole("button", { name: /^Model and effort: / })
    ?.getAttribute("aria-label");
}

test("with the model menu open and the focus in the message field, Space and Enter pick no row, and Enter sends the message", async (t) => {
  reduceMotion(t);
  const held = heldApi(t);
  await drawOwnSession();
  const field = screen.getByRole("textbox", { name: "Message Claude" });
  fireEvent.change(field, { target: { value: "Make it wider" } });
  // A press focuses the face, as a browser does.
  const opener = screen.getByRole("button", { name: /^Model and effort: / });
  opener.focus();
  fireEvent.click(opener);
  await screen.findByRole(
    "menuitem",
    { name: "All models" },
    { timeout: 10_000 },
  );
  // The surface takes the focus in a timer of the package's own.
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  // The menu's own keys, on the focused element, open All models and move
  // the focus to Haiku 5.5, its second model.
  const key = (name: string) =>
    fireEvent.keyDown(document.activeElement ?? document.body, { key: name });
  key("ArrowRight");
  key("ArrowDown");
  const menuFocus = document.activeElement?.getAttribute("aria-label");
  field.focus();
  const spaceKept = fireEvent.keyDown(field, { key: " " });
  fireEvent.keyDown(field, { key: "Enter" });
  await act(async () => {
    await held.arrived(1);
    held.answer(accepted(5));
    await setImmediate();
  });
  assert.deepEqual(
    {
      menuFocus,
      spaceKept,
      face: face(),
      sent: await bodies(held.requests),
    },
    {
      menuFocus: "Haiku 5.5",
      spaceKept: true,
      face: "Model and effort: Opus 5.5, High",
      sent: [
        { body: "Make it wider", model: "claude-opus-5-5", effort: "high" },
      ],
    },
  );
});
