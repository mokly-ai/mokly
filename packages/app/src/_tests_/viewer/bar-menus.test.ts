import "../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent, render, screen } from "@testing-library/react";

import { focused, loadBar, maya, reader, sam } from "./bar-menus";

const loaded = loadBar();

/** Wait until the menu of this name shows. */
async function shows(name: string) {
  await screen.findByRole("menu", { name }, { timeout: 10_000 });
}

/** Press a control that the keyboard reached, as Enter does. */
function press(control: HTMLElement) {
  act(() => control.focus());
  fireEvent.click(control);
}

/** How many menus of this name show. */
function menus(name: string): number {
  return screen.queryAllByRole("menu", { name }).length;
}

/** Press Escape where focus is. */
function escape() {
  fireEvent.keyDown(document.activeElement ?? document.body, {
    key: "Escape",
  });
}

test("the account menu opened while a person's menu is open is the one menu, and Escape gives the focus to Account", async () => {
  const bar = await loaded;
  render(bar({ people: [maya, sam] }));
  press(screen.getByRole("button", { name: "Maya Chen, Home" }));
  await shows("Maya Chen");

  press(screen.getByRole("button", { name: reader }));
  assert.equal(menus("Maya Chen"), 0, "the person's menu closed");
  assert.equal(focused(), "button " + reader, "focus stays on Account");
  await shows("Account");
  assert.equal(focused(), "menuitem Settings");
  escape();
  assert.equal(menus("Account"), 0);
  assert.equal(focused(), "button " + reader);
});

test("a person's menu opened while the account menu is open is the one menu, and Escape gives the focus to the person", async () => {
  const bar = await loaded;
  render(bar({ people: [maya, sam] }));
  press(screen.getByRole("button", { name: reader }));
  await shows("Account");

  press(screen.getByRole("button", { name: "Maya Chen, Home" }));
  assert.equal(menus("Account"), 0, "the account menu closed");
  assert.equal(focused(), "button Maya Chen, Home", "focus stays on her");
  await shows("Maya Chen");
  assert.equal(focused(), "menuitem Go to");
  escape();
  assert.equal(menus("Maya Chen"), 0);
  assert.equal(focused(), "button Maya Chen, Home");
});

test("an overlay that the address names closes the open menu, and the menu stays closed after it", async () => {
  const bar = await loaded;
  const view = render(bar({ people: [maya] }));
  press(screen.getByRole("button", { name: reader }));
  await shows("Account");
  view.rerender(bar({ people: [maya], overlaid: true }));
  assert.equal(menus("Account"), 0);
  view.rerender(bar({ people: [maya] }));
  assert.equal(menus("Account"), 0);
});
