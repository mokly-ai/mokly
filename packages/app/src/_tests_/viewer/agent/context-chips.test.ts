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
import type { ReactNode } from "react";

import { assertSameElement } from "../../../../../../tests/helpers/dom_assertions";
import type { MessageContext } from "../../../viewer/agent/message-context";

import { noContext } from "./context-fixture";
import { failedTurn, reader } from "./failed-turn-fixture";
import { noFiles } from "./files-fixture";

/*
 * The context chip in a DOM: first in the composer's row of chips with
 * Remove, and under a sent message without it. A failed turn's Try again
 * sends each message with its own context. `@mokly/ui`, which exports only
 * its ES modules, resolves to them, and Expo Router to the press doubles.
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

const element: MessageContext = {
  branch: "jo/one",
  frame: {
    screenPath: "screens/home",
    viewport: "desktop",
    colorScheme: "light",
  },
  screenTitle: "Home",
  selection: {
    kind: "element",
    element: {
      screenPath: "screens/home",
      viewport: "desktop",
      colorScheme: "light",
      owner: { kind: "root" },
      path: [1],
      tag: "button",
      id: null,
      className: "hero-action",
      text: 7,
    },
    component: null,
  },
};

function draw(children: ReactNode) {
  return render(
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children,
    }),
  );
}

test("the composer's chip stands first in the Attachments list, names the element in its screen, and ends with Remove, which also stops a send that waits", async (t) => {
  t.after(cleanup);
  const { composerChips } = await import("../../../viewer/agent/attachments");
  let removed = 0;
  let stopped = 0;
  draw(
    composerChips(
      { ...noContext, context: element, remove: () => (removed += 1) },
      { ...noFiles, stop: () => (stopped += 1) },
      false,
    ),
  );
  const list = screen.getByRole("list", { name: "Attachments" });
  const [chip] = within(list).getAllByRole("listitem");
  assert.ok(chip);
  assert.match(chip.textContent, /button\.hero-action\s*in Home/);
  fireEvent.click(
    within(chip).getByRole("button", { name: "Remove button.hero-action" }),
  );
  assert.deepEqual([removed, stopped], [1, 1]);
});

test("under a sent message the log shows the chip of its context with no Remove, and Try again sends each message with its own context", async (t) => {
  t.after(cleanup);
  const { SessionLog } = await import("../../../viewer/agent/log");
  const events = failedTurn(null).map((event) =>
    event.kind === "message" && event.messageId === "m1"
      ? { ...event, context: element }
      : event,
  );
  const resent: unknown[] = [];
  draw(
    createElement(SessionLog, {
      events,
      readerId: reader.id,
      onRetry: (messages) => resent.push(messages),
    }),
  );
  const lists = screen.getAllByRole("list", { name: "Attachments" });
  assert.equal(lists.length, 1);
  const list = lists[0];
  assert.ok(list);
  assert.match(list.textContent, /button\.hero-action\s*in Home/);
  assertSameElement(within(list).queryByRole("button"), null);
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  assert.deepEqual(resent, [
    [
      { body: "Change the hero button", context: element },
      { body: "Also update the footer", context: null },
    ],
  ]);
});
