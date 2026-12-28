import "../../dom";
import "./palette-fixtures";

import assert from "node:assert/strict";
import { test } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { fireEvent, render, screen } from "@testing-library/react";
import { createElement } from "react";

import type { PanelRow } from "../../../viewer/panels/panel-rows";

/**
 * The searched list of the palette's tabs, mounted in a DOM: the row that the
 * search's keys are on stays in view when a read updates the rows above it.
 */

/** A row with one title, which is also its key. */
const row = (title: string) => ({ id: title, title });

test("the active row scrolls into view again when rows arrive above it", async () => {
  const { SearchList } = await import("../../../viewer/panels/search-list");
  const { ViewerPanel } = await import("../../../viewer/panel");
  const list = (branches: string[], pulls: string[]) =>
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(ViewerPanel, {
        id: "switcher",
        title: "Search",
        onClose: () => undefined,
        children: createElement(SearchList, {
          query: "",
          onQuery: () => undefined,
          groups: [
            { label: "Branches", rows: branches.map(row) },
            { label: "Pull requests", rows: pulls.map(row) },
          ],
          start: "#7",
          listName: "References",
          children: ({ listbox }) => listbox,
        }),
      }),
    });
  const scrolled: (string | null)[] = [];
  const own = Element.prototype.scrollIntoView;
  Element.prototype.scrollIntoView = function (this: Element) {
    scrolled.push(this.textContent);
  };
  const view = render(list(["main"], ["#7"]));
  try {
    fireEvent.focus(screen.getByRole("combobox"));
    assert.deepEqual(scrolled, ["#7"]);
    // The same rows again, and a row below it, leave the list where it is.
    view.rerender(list(["main"], ["#7", "#6"]));
    assert.deepEqual(scrolled, ["#7"]);
    view.rerender(list(["main", "topic"], ["#7", "#6"]));
    assert.deepEqual(scrolled, ["#7", "#7"]);
  } finally {
    view.unmount();
    Element.prototype.scrollIntoView = own;
  }
});

/** The palette's History tab with the day group Today, which lists `rows`. */
async function today(rows: PanelRow[]) {
  const { SearchList } = await import("../../../viewer/panels/search-list");
  const { ViewerPanel } = await import("../../../viewer/panel");
  return createElement(SharedUiThemeProvider, {
    theme: paletteUiTheme("light"),
    children: createElement(ViewerPanel, {
      id: "history",
      title: "History",
      onClose: () => undefined,
      children: createElement(SearchList, {
        query: "",
        onQuery: () => undefined,
        groups: [{ label: "Today", rows }],
        listName: "History",
        children: ({ listbox }) => listbox,
      }),
    }),
  });
}

test("an option says its row's failed build, which stays a link of its own", async () => {
  const flag = { label: "Build failed", href: "/builds/1" };
  const view = render(
    await today([
      { ...row("Change the form"), href: "/commits/1", flag },
      { ...row("Add the table"), href: "/commits/2" },
    ]),
  );
  try {
    const options = ["Change the form Build failed", "Add the table"];
    for (const name of options) screen.getByRole("option", { name });
    const build = screen.getByRole("link", { name: "Build failed" });
    assert.equal(build.getAttribute("href"), flag.href);
  } finally {
    view.unmount();
  }
});

test("an option says that its row is Current, with and without a link", async () => {
  const current = { current: true, mark: "Current" };
  const view = render(
    await today([
      { ...row("Change the form"), href: "/commits/1", ...current },
      { ...row("Add the table"), ...current },
    ]),
  );
  try {
    for (const name of ["Change the form Current", "Add the table Current"])
      screen.getByRole("option", { name });
  } finally {
    view.unmount();
  }
});
