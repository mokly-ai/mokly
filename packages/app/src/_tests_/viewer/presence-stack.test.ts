import "../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { createElement } from "react";

import type { BarPerson } from "../../viewer/presence-menu";

// Expo Router cannot load outside its runtime, so the router resolves to the
// press doubles. The package Button and Popover stay the real ones, because
// the menus open from them.
const doubles = new URL("../press-doubles.ts", import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "expo-router")
      return { url: doubles, shortCircuit: true };
    return next(specifier, context);
  },
});

// happy-dom lays nothing out, so React Native Web reads a document 0px wide,
// and the app would draw its touch composition, whose menus open as sheets.
// A pointer viewport is wide, so the document takes a desktop width.
for (const [side, size] of [
  ["clientWidth", 1280],
  ["clientHeight", 800],
] as const)
  Object.defineProperty(document.documentElement, side, { value: size });
window.dispatchEvent(new Event("resize"));

const maya: BarPerson = { id: "maya", name: "Maya Chen", color: 1 };
const sam: BarPerson = { id: "sam", name: "Sam", color: 2 };
const alex: BarPerson = { id: "alex", name: "Alex", color: 3 };
const priya: BarPerson = { id: "priya", name: "Priya Shah", color: 7 };
const noor: BarPerson = { id: "noor", name: "Noor Haddad", color: 5 };

/** The full bar's people over the viewer screen's menu state, in the DOM. */
async function load() {
  const { CompactBarProvider } = await import("../../viewer/bar-width");
  const { PresenceSlot } = await import("../../viewer/presence-stack");
  const { usePresenceMenu } = await import("../../viewer/presence-controls");

  function Bar({ people }: { people: readonly BarPerson[] }) {
    const menu = usePresenceMenu(people, {
      compact: false,
      following: false,
      closed: false,
    });
    return createElement(PresenceSlot, {
      input: {
        people,
        reconnecting: false,
        menu: menu.shown,
        onMenu: menu.choose,
        onGoTo: () => undefined,
        onFollow: () => undefined,
        onStop: () => undefined,
      },
    });
  }

  return (people: readonly BarPerson[]) =>
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(CompactBarProvider, {
        compact: false,
        labels: true,
        children: createElement(Bar, { people }),
      }),
    });
}

const loaded = load();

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

test("an open list names the people behind the count now", async () => {
  const bar = await loaded;
  const view = render(bar([maya, sam, alex, priya, noor]));
  await openCount("2 more people");
  assert.deepEqual(rows(), ["Priya Shah", "Noor Haddad"]);
  view.rerender(bar([maya, alex, priya, noor]));
  assert.deepEqual(rows(), ["Noor Haddad"]);
});

test("a list whose count went stays closed when a count comes back, and the last avatar takes its focus", async () => {
  const bar = await loaded;
  const view = render(bar([maya, sam, alex, priya]));
  await openCount("1 more person");
  const list = screen.getByRole("menu", { name: "People here" });
  assert.ok(list.contains(document.activeElement), "the list holds focus");

  view.rerender(bar([maya, alex, priya]));
  const avatar = screen.getByRole("button", { name: "Priya Shah" });
  assert.equal(
    document.activeElement?.getAttribute("aria-label"),
    "Priya Shah",
  );
  assert.ok(avatar.contains(document.activeElement), "the avatar holds focus");
  view.rerender(bar([maya, alex, priya, noor]));
  const count = screen.getByRole("button", { name: "1 more person" });
  assert.equal(count.getAttribute("aria-expanded"), "false");
});
