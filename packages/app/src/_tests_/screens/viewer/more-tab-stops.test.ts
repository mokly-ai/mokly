import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { fireEvent, render, screen } from "@testing-library/react";
import { createElement } from "react";

import { slotInput, slots } from "./slot-input";

/** The names of the controls that the Tab key reaches, in its order. */
function tabStops(): (string | null)[] {
  const body = screen.getByRole("menu", { name: "More" }).parentElement;
  assert.ok(body);
  return [...body.querySelectorAll<HTMLElement>("[tabindex='0']")].map(
    (stop) => stop.getAttribute("aria-label") ?? stop.textContent,
  );
}

const row = (name: string) => screen.getByRole("menuitem", { name });

// The popover draws the same rows in the same menu body.
test("Tab reaches More's rows, the Theme choice and the account's rows", async () => {
  const { MoreSheet } = await import("../../../screens/viewer/more-menu");
  const { barPlacement } = await slots();
  const input = {
    ...(await slotInput({ pullRequest: null })),
    placement: barPlacement(true),
    moreOpen: true,
    menuOpen: true,
  };
  render(
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(MoreSheet, {
        input,
        reader: { name: "Jordan Lee" },
      }),
    }),
  );
  const project = input.project.name;
  assert.deepEqual(tabStops(), [project, "Light", "Settings"]);

  // The arrows still move through the rows of both menus, and each menu keeps
  // its own row for Tab to come back to.
  row(project).focus();
  fireEvent.keyDown(row(project), { key: "ArrowDown" });
  assert.ok(document.activeElement === row("History"));
  fireEvent.keyDown(row("History"), { key: "End" });
  assert.ok(document.activeElement === row("Sign out"));
  assert.deepEqual(tabStops(), ["History", "Light", "Sign out"]);
});
