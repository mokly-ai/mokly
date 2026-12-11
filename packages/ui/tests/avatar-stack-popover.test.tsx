import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { createEvent, fireEvent, render, screen } from "@testing-library/react";

import type { PresencePerson } from "../src/avatar-menu/avatar-menu.js";
import { AvatarStack } from "../src/avatar-stack/avatar-stack.js";

import { assertSameElement } from "./dom-assertions.js";

const noPlace: PresencePerson = {
  color: 1,
  id: "noor",
  kind: "person",
  name: "Noor",
};

function renderStack(people: readonly PresencePerson[]) {
  return render(
    <section data-testid="canvas-root">
      <AvatarStack onFollow={() => {}} onGoTo={() => {}} people={people} />
    </section>,
  );
}

test("an identity popover takes focus and handles Escape before the canvas", () => {
  const { getByTestId } = renderStack([noPlace]);
  let canvasEscapes = 0;
  getByTestId("canvas-root").addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !event.defaultPrevented) canvasEscapes++;
  });
  const trigger = screen.getByRole("button", { name: "Noor" });
  fireEvent.click(trigger);
  assert.equal(trigger.getAttribute("aria-haspopup"), "dialog");
  const popover = screen.getByRole("dialog", { name: "Noor" });
  assertSameElement(document.activeElement, popover);
  const escape = createEvent.keyDown(popover, { key: "Escape" });
  fireEvent(popover, escape);
  assert.equal(escape.defaultPrevented, true);
  assert.equal(canvasEscapes, 0);
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
  assertSameElement(document.activeElement, trigger);
});

test("an overflow row moves focus to the identity popover and Tab closes it", () => {
  const others = ["Maya", "Sam", "Alex"].map((name) => ({
    ...noPlace,
    id: name,
    name,
    place: "Home",
  }));
  renderStack([...others, noPlace]);
  const trigger = screen.getByRole("button", { name: "1 more person" });
  fireEvent.click(trigger);
  assert.equal(trigger.getAttribute("aria-haspopup"), "menu");
  const row = screen.getByRole("menuitem", { name: "Noor" });
  assertSameElement(document.activeElement, row);
  fireEvent.click(row);
  const popover = screen.getByRole("dialog", { name: "Noor" });
  assert.equal(trigger.getAttribute("aria-haspopup"), "dialog");
  assertSameElement(document.activeElement, popover);
  fireEvent.keyDown(popover, { key: "Tab" });
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
  assertSameElement(document.activeElement, trigger);
});
