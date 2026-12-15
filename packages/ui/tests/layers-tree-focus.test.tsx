import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { fireEvent, screen } from "@testing-library/react";

import { assertSameElement } from "./dom-assertions.js";
import { markedAt, renderTree } from "./layers-tree-fixture.js";

function row(name: string): HTMLElement {
  return screen.getByRole("treeitem", { name });
}

function press(key: string): boolean {
  return fireEvent.keyDown(document.activeElement ?? document.body, { key });
}

/** The name of the row that holds the tab stop. */
function tabStop(): string | null {
  return screen.getAllByRole("treeitem").find((item) => item.tabIndex === 0)!
    .textContent;
}

test("a selection that changes while a row holds the focus moves the focus with the tab stop, and Enter, Right, and Down act from the new marked row", () => {
  const calls: unknown[][] = [];
  const { update } = renderTree(markedAt("action"), calls);
  // The reader pressed the Action's row, which holds the focus.
  row("Action · primary").focus();
  // An Escape step selects the holding section.
  update(markedAt("section"));
  assertSameElement(document.activeElement, row("section.actions"));
  assert.equal(tabStop(), "section.actions");
  press("Enter");
  // A canvas click selects the Toolbar, whose row is closed.
  update(markedAt("toolbar"));
  assertSameElement(document.activeElement, row("Toolbar · toolbar"));
  press("ArrowRight");
  // Another change selects the top row, and Down moves from it.
  update(markedAt("main"));
  press("ArrowDown");
  assertSameElement(document.activeElement, row("Toolbar · toolbar"));
  assert.deepEqual(calls, [
    ["select", "section"],
    ["disclosure", "toolbar", true],
  ]);
});

test("a selection that changes while the focus is outside the tree moves no focus and takes the tab stop", (t) => {
  const outside = document.createElement("button");
  document.body.append(outside);
  t.after(() => outside.remove());
  const { update } = renderTree(markedAt("action"));
  outside.focus();
  update(markedAt("section"));
  assertSameElement(document.activeElement, outside);
  assert.equal(tabStop(), "section.actions");
});

test("a cleared selection leaves the focus and the tab stop on the focused row, and the keys act from it", () => {
  const { update } = renderTree(markedAt("action"));
  row("Action · primary").focus();
  update(markedAt(undefined));
  assertSameElement(document.activeElement, row("Action · primary"));
  assert.equal(tabStop(), "Action · primary");
  press("ArrowDown");
  assertSameElement(document.activeElement, row("footer"));
});
