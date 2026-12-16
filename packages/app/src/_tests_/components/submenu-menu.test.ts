import "../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { Button } from "@firna/ui/button";
import type { DropdownListEntry } from "@firna/ui/dropdown";
import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createElement, useRef, useState } from "react";
import type { View } from "react-native";

import { SubmenuMenu } from "../../components/submenu-menu";

/*
 * A menu whose row opens a submenu beside it, on a pointer surface, in a
 * DOM: the keyboard moves through the menu, opens the submenu with the right
 * arrow, picks in it with Enter, and closes it with the left arrow or Escape
 * before Escape closes the menu. Tab and Shift+Tab close the menu and go on.
 */

/** A row that records its press. */
function item(id: string, picks: string[]): DropdownListEntry {
  return { id, label: id, type: "item", onPress: () => picks.push(id) };
}

/** Draw a trigger with its open menu, and record each pick and each close. */
async function drawn() {
  const picks: string[] = [];
  const closes: number[] = [];
  function Harness() {
    const anchor = useRef<View>(null);
    const [open, setOpen] = useState(false);
    return createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: [
        createElement(Button, {
          key: "trigger",
          accessibilityLabel: "Model and effort",
          buttonRef: anchor,
          onPress: () => setOpen(true),
          children: "Opus 5.5 High",
        }),
        createElement(SubmenuMenu, {
          key: "menu",
          label: "Model and effort",
          anchorRef: anchor,
          open,
          onClose: () => {
            closes.push(1);
            setOpen(false);
          },
          entries: [
            item("Opus 5.5", picks),
            { id: "all-models", label: "All models", type: "item" },
          ],
          submenus: {
            "all-models": {
              label: "All models",
              entries: [item("Haiku 5.5", picks), item("GPT-6.2 Sol", picks)],
            },
          },
          back: "Back",
          compact: false,
        }),
      ],
    });
  }
  render(createElement(Harness));
  fireEvent.click(screen.getByRole("button", { name: "Model and effort" }));
  // The menu draws its rows once the package has measured the trigger, in a
  // timer of its own, so the lookup waits for the row itself.
  const all = await screen.findByRole(
    "menuitem",
    { name: "All models" },
    { timeout: 10_000 },
  );
  return { picks, closes, all };
}

function key(name: string): void {
  fireEvent.keyDown(document.body, { key: name });
}

test("the right arrow opens a submenu beside the menu, and Enter picks its row and closes the menu", async (t) => {
  t.after(cleanup);
  const { picks, closes, all } = await drawn();
  key("ArrowDown");
  key("ArrowRight");
  const submenu = await screen.findByRole(
    "menu",
    { name: "All models" },
    { timeout: 10_000 },
  );
  assert.equal(all.getAttribute("aria-expanded"), "true");
  assert.ok(screen.getByRole("menu", { name: "Model and effort" }));
  assert.equal(submenu.textContent, "Haiku 5.5GPT-6.2 Sol");
  key("ArrowDown");
  key("Enter");
  assert.deepEqual(
    { picks, closes: closes.length },
    {
      picks: ["GPT-6.2 Sol"],
      closes: 1,
    },
  );
});

test("the left arrow and Escape close the submenu and keep the menu, and a second Escape closes the menu", async (t) => {
  t.after(cleanup);
  const { picks, closes, all } = await drawn();
  key("ArrowDown");
  key("ArrowRight");
  await screen.findByRole("menu", { name: "All models" }, { timeout: 10_000 });
  key("ArrowLeft");
  assert.equal(screen.queryAllByRole("menu", { name: "All models" }).length, 0);
  assert.equal(all.getAttribute("aria-expanded"), "false");
  key("Enter");
  await screen.findByRole("menu", { name: "All models" }, { timeout: 10_000 });
  key("Escape");
  assert.equal(screen.queryAllByRole("menu", { name: "All models" }).length, 0);
  assert.equal(closes.length, 0);
  key("Escape");
  assert.deepEqual({ picks, closes: closes.length }, { picks: [], closes: 1 });
});

test("Tab and Shift+Tab close the menu and keep their key, so the focus moves on", async (t) => {
  t.after(cleanup);
  const kept: Record<string, boolean> = {};
  const { picks, closes } = await drawn();
  kept.tab = fireEvent.keyDown(document.body, { key: "Tab" });
  fireEvent.click(screen.getByRole("button", { name: "Model and effort" }));
  await screen.findByRole(
    "menuitem",
    { name: "All models" },
    { timeout: 10_000 },
  );
  kept.shiftTab = fireEvent.keyDown(document.body, {
    key: "Tab",
    shiftKey: true,
  });
  assert.deepEqual(
    { kept, picks, closes: closes.length },
    { kept: { tab: true, shiftTab: true }, picks: [], closes: 2 },
  );
});
