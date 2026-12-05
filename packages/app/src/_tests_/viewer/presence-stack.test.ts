import "../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent, render, screen, within } from "@testing-library/react";

import { alex, focused, loadBar, maya, noor, priya, sam } from "./bar-menus";

const loaded = loadBar();

/** Open the count's list, and wait until its popover shows it. */
async function openCount(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
  await screen.findByRole("menu", { name: "People here" }, { timeout: 10_000 });
}

/** The names of the rows of the open list of people. */
function rows(): string[] {
  const list = screen.getByRole("menu", { name: "People here" });
  return within(list)
    .getAllByRole("menuitem")
    .map((row) => row.getAttribute("aria-label") ?? "");
}

/** Press Escape where focus is: false when a handler prevented its default. */
function escape(): boolean {
  const target = document.activeElement ?? document.body;
  return fireEvent.keyDown(target, { key: "Escape" });
}

test("an open list names the people behind the count now", async () => {
  const bar = await loaded;
  const view = render(bar({ people: [maya, sam, alex, priya, noor] }));
  await openCount("2 more people");
  assert.deepEqual(rows(), ["Priya Shah", "Noor Haddad"]);
  view.rerender(bar({ people: [maya, alex, priya, noor] }));
  assert.deepEqual(rows(), ["Noor Haddad"]);
});

test("a list whose count went stays closed when a count comes back, and the last avatar takes its focus", async () => {
  const bar = await loaded;
  const view = render(bar({ people: [maya, sam, alex, priya] }));
  await openCount("1 more person");
  const list = screen.getByRole("menu", { name: "People here" });
  assert.ok(list.contains(document.activeElement), "the list holds focus");

  view.rerender(bar({ people: [maya, alex, priya] }));
  const avatar = screen.getByRole("button", { name: "Priya Shah" });
  assert.equal(
    document.activeElement?.getAttribute("aria-label"),
    "Priya Shah",
  );
  assert.ok(avatar.contains(document.activeElement), "the avatar holds focus");
  view.rerender(bar({ people: [maya, alex, priya, noor] }));
  const count = screen.getByRole("button", { name: "1 more person" });
  assert.equal(count.getAttribute("aria-expanded"), "false");
});

/** How many menus of this name show. */
function menus(name: string): number {
  return screen.queryAllByRole("menu", { name }).length;
}

test("a person's menu opens on Go to, and Escape closes it and gives the focus back to their avatar", async () => {
  const bar = await loaded;
  render(bar({ people: [maya, sam] }));
  const avatar = screen.getByRole("button", { name: "Maya Chen, Home" });
  assert.equal(avatar.getAttribute("aria-haspopup"), "menu");
  act(() => avatar.focus());
  fireEvent.click(avatar);
  await screen.findByRole("menu", { name: "Maya Chen" }, { timeout: 10_000 });
  assert.equal(focused(), "menuitem Go to");
  assert.equal(escape(), false, "Escape's default is prevented");
  assert.equal(menus("Maya Chen"), 0);
  assert.equal(focused(), "button Maya Chen, Home");
});

test("Escape closes the list of people and gives the focus back to its count", async () => {
  const bar = await loaded;
  render(bar({ people: [maya, sam, alex, priya, noor] }));
  const count = screen.getByRole("button", { name: "2 more people" });
  act(() => count.focus());
  await openCount("2 more people");
  assert.equal(focused(), "menuitem Priya Shah");
  assert.equal(escape(), false, "Escape's default is prevented");
  assert.equal(menus("People here"), 0);
  assert.equal(focused(), "button 2 more people");
});

test("a row that shows a person with no place gives the focus to who they are, and Escape gives it back to the count", async () => {
  const bar = await loaded;
  render(bar({ people: [maya, sam, alex, priya, noor] }));
  const count = screen.getByRole("button", { name: "2 more people" });
  act(() => count.focus());
  await openCount("2 more people");
  const list = screen.getByRole("menu", { name: "People here" });
  const first = within(list).getByRole("menuitem", { name: "Priya Shah" });
  fireEvent.keyDown(first, { key: "ArrowDown" });
  const row = within(list).getByRole("menuitem", { name: "Noor Haddad" });
  assert.equal(focused(), "menuitem Noor Haddad");

  fireEvent.click(row);
  assert.equal(focused(), "group Noor Haddad");
  assert.equal(menus("People here"), 0);
  assert.equal(escape(), false, "Escape's default is prevented");
  assert.equal(
    screen.queryAllByRole("group", { name: "Noor Haddad" }).length,
    0,
  );
  assert.equal(focused(), "button 2 more people");
});

test("a person whose page shows no publication opens a dialog of who they are, which takes the focus until Escape", async () => {
  const bar = await loaded;
  render(bar({ people: [maya, noor] }));
  const avatar = screen.getByRole("button", { name: "Noor Haddad" });
  assert.equal(avatar.getAttribute("aria-haspopup"), "dialog");
  act(() => avatar.focus());
  fireEvent.click(avatar);
  await screen.findByRole(
    "group",
    { name: "Noor Haddad" },
    { timeout: 10_000 },
  );
  assert.equal(focused(), "group Noor Haddad");
  assert.equal(escape(), false, "Escape's default is prevented");
  assert.equal(focused(), "button Noor Haddad");
});
