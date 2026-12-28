import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { useState } from "react";

import { LayersTree } from "../src/layers-tree/layers-tree.js";

import { assertSameElement } from "./dom-assertions.js";
import { markedAt, READY, renderTree, ROWS } from "./layers-tree-fixture.js";

function row(name: string): HTMLElement {
  return screen.getByRole("treeitem", { name });
}

function press(key: string): boolean {
  return fireEvent.keyDown(document.activeElement ?? document.body, { key });
}

test("Up, Down, Home, and End move the one tab stop and the focus between rows", () => {
  renderTree(ROWS);
  row("main.welcome").focus();
  assert.equal(press("ArrowDown"), false);
  assertSameElement(document.activeElement, row("Toolbar · toolbar"));
  press("End");
  assertSameElement(document.activeElement, row("footer"));
  press("ArrowUp");
  assertSameElement(document.activeElement, row("Action · primary"));
  press("Home");
  assertSameElement(document.activeElement, row("main.welcome"));
  // The first row has no row above it, and another key is left to the page.
  press("ArrowUp");
  assertSameElement(document.activeElement, row("main.welcome"));
  assert.equal(press("Tab"), true);
  assert.deepEqual(
    screen.getAllByRole("treeitem").map((item) => item.tabIndex),
    [0, -1, -1, -1, -1, -1],
  );
});

test("Right opens a closed row and enters an open one, and Left closes an open row or moves to its parent", () => {
  const calls: unknown[][] = [];
  renderTree(ROWS, calls);
  row("main.welcome").focus();
  press("ArrowDown");
  assert.equal(press("ArrowRight"), false);
  press("ArrowDown");
  press("ArrowRight");
  assertSameElement(document.activeElement, row("children · from Welcome"));
  press("ArrowRight");
  press("ArrowLeft");
  assertSameElement(document.activeElement, row("section.actions"));
  press("ArrowLeft");
  assertSameElement(document.activeElement, row("section.actions"));
  press("End");
  // A row without rows and a top row leave Right and Left to the page.
  assert.equal(press("ArrowRight"), true);
  assert.equal(press("ArrowLeft"), true);
  assert.deepEqual(calls, [
    ["disclosure", "toolbar", true],
    ["disclosure", "slot", true],
    ["disclosure", "section", false],
  ]);
});

test("a press or Enter selects a component or an element, and opens or closes a slot", () => {
  const calls: unknown[][] = [];
  renderTree(ROWS, calls);
  fireEvent.click(row("Action · primary"));
  fireEvent.click(row("section.actions"));
  fireEvent.click(row("children · from Welcome"));
  row("children · from Welcome").focus();
  press("Enter");
  press("ArrowUp");
  press("Enter");
  assert.deepEqual(calls, [
    ["select", "action"],
    ["select", "section"],
    ["disclosure", "slot", true],
    ["disclosure", "slot", true],
    ["select", "section"],
  ]);
});

test("a press on a disclosure opens or closes its row and selects nothing", () => {
  const calls: unknown[][] = [];
  const { container } = renderTree(ROWS, calls);
  const disclosures = container.querySelectorAll("[data-layer-disclosure]");
  fireEvent.click(disclosures[1]!);
  fireEvent.click(disclosures[0]!);
  assert.deepEqual(calls, [
    ["disclosure", "toolbar", true],
    ["disclosure", "main", false],
  ]);
});

test("the pointer over a row reports the row, and leaving reports none", () => {
  const calls: unknown[][] = [];
  renderTree(ROWS, calls);
  fireEvent.pointerEnter(row("Action · primary"));
  fireEvent.pointerLeave(row("Action · primary"));
  fireEvent.pointerEnter(row("children · from Welcome"));
  assert.deepEqual(calls, [
    ["hover", "action"],
    ["hover", undefined],
    ["hover", "slot"],
  ]);
});

/** Give an element a layout that happy-dom does not compute. */
function lay(element: Element, sizes: Record<string, number>) {
  for (const [name, value] of Object.entries(sizes))
    Object.defineProperty(element, name, { configurable: true, value });
}

test("a new selection scrolls its row into view with a row of room, and its start in view sideways", () => {
  const deep = ROWS.map((item) =>
    item.id === "action" ? { ...item, depth: 20 } : item,
  );
  const { container, update } = renderTree(deep);
  const region = container.querySelector(".mbk-layers-scroll")!;
  lay(region, { clientHeight: 96, clientWidth: 200 });
  lay(row("Action · primary"), { offsetHeight: 24, offsetTop: 240 });
  lay(row("section.actions"), { offsetHeight: 24, offsetTop: 120 });
  lay(row("main.welcome"), { offsetHeight: 24, offsetTop: 0 });
  update(deep.map((item) => ({ ...item, marked: item.id === "action" })));
  // 240 + 24 + 24 - 96 below, and the start at 8 + 20 × 12, less the inset.
  assert.deepEqual([region.scrollTop, region.scrollLeft], [192, 240]);
  assertSameElement(
    container.querySelector('[tabindex="0"]'),
    row("Action · primary"),
  );
  // A row above the view: 120 - 24, and its start at 8 + 12, less the inset.
  update(deep.map((item) => ({ ...item, marked: item.id === "section" })));
  assert.deepEqual([region.scrollTop, region.scrollLeft], [96, 12]);
  update(deep.map((item) => ({ ...item, marked: item.id === "main" })));
  assert.deepEqual([region.scrollTop, region.scrollLeft], [0, 0]);
  // The same selection again leaves the region where the reader scrolled it.
  region.scrollTop = 72;
  update(deep.map((item) => ({ ...item, marked: item.id === "main" })));
  assert.equal(region.scrollTop, 72);
});

test("a region that shrinks, also in steps, keeps the marked row in view with a row of room when it stood in view, and leaves a row that the reader scrolled away from", (t) => {
  const resizes: (() => void)[] = [];
  // Node 22 has no `t.mock.property`, so the test defines the observer and
  // puts the earlier one back after it.
  const previous = Object.getOwnPropertyDescriptor(
    globalThis,
    "ResizeObserver",
  );
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "ResizeObserver", previous);
    else Reflect.deleteProperty(globalThis, "ResizeObserver");
  });
  Object.defineProperty(globalThis, "ResizeObserver", {
    configurable: true,
    writable: true,
    value: class Observer {
      constructor(callback: ResizeObserverCallback) {
        resizes.push(() => callback([], this));
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  });
  const { container, update } = renderTree(ROWS);
  const region = container.querySelector(".mbk-layers-scroll")!;
  lay(region, { clientHeight: 240, clientWidth: 200 });
  lay(row("Action · primary"), { offsetHeight: 24, offsetTop: 192 });
  update(ROWS.map((item) => ({ ...item, marked: item.id === "action" })));
  assert.equal(region.scrollTop, 0);
  // The sheet lowers in steps, as its height transition draws it. At each
  // step the row ends at 216, with a row of room below it.
  for (const height of [216, 200, 160, 96]) {
    lay(region, { clientHeight: height, clientWidth: 200 });
    resizes.at(-1)!();
    assert.equal(region.scrollTop, 216 + 24 - height, `${height}px`);
  }
  // The reader scrolls the row away; a later shrink leaves it there.
  region.scrollTop = 0;
  fireEvent.scroll(region);
  lay(region, { clientHeight: 240, clientWidth: 200 });
  resizes.at(-1)!();
  lay(region, { clientHeight: 96, clientWidth: 200 });
  region.scrollTop = 0;
  lay(row("Action · primary"), { offsetHeight: 24, offsetTop: 300 });
  resizes.at(-1)!();
  assert.equal(region.scrollTop, 0);
});

test("a new selection takes the tab stop from the row that the reader moved to", () => {
  const { update } = renderTree(markedAt(undefined));
  row("main.welcome").focus();
  press("ArrowDown");
  press("ArrowDown");
  assert.equal(row("section.actions").tabIndex, 0);
  update(markedAt("footer"));
  assert.equal(row("footer").tabIndex, 0);
  assert.equal(row("section.actions").tabIndex, -1);
});

test("a change of the rows reports the row under the pointer again, and the end of its hover when it goes", () => {
  const calls: unknown[][] = [];
  const { update } = renderTree(ROWS, calls);
  fireEvent.pointerEnter(row("Action · primary"));
  update([...ROWS]);
  // Its parent closes, so the row goes from under the resting pointer.
  const closed = ROWS.filter(({ id }) => id !== "action");
  update(closed);
  // The row comes back, and the pointer has not entered it.
  update(ROWS);
  assert.deepEqual(calls, [
    ["hover", "action"],
    ["hover", "action"],
    ["hover", undefined],
  ]);
});

test("a tree that goes ends the hover of its row", () => {
  const calls: unknown[][] = [];
  renderTree(ROWS, calls);
  fireEvent.pointerEnter(row("footer"));
  cleanup();
  assert.deepEqual(calls, [
    ["hover", "footer"],
    ["hover", undefined],
  ]);
});

test("a tree without a row under the pointer reports no hover when its rows change or go", () => {
  const calls: unknown[][] = [];
  const { update } = renderTree(ROWS, calls);
  fireEvent.pointerEnter(row("footer"));
  fireEvent.pointerLeave(row("footer"));
  update(ROWS.slice(0, 2));
  cleanup();
  assert.deepEqual(calls, [
    ["hover", "footer"],
    ["hover", undefined],
  ]);
});

test("a host whose rows are new at each render hears each change once, through its newest callback", async () => {
  const heard: string[] = [];
  let show = (_page: string) => {};
  function Host() {
    const [page, setPage] = useState("first");
    const [, setHovered] = useState({});
    show = setPage;
    return (
      <LayersTree
        count="1 frame"
        head={READY}
        onHover={(id) => {
          heard.push(`${page} ${id}`);
          setHovered({ id });
        }}
        rows={ROWS.map((entry) => ({ ...entry }))}
      />
    );
  }
  render(<Host />);
  await act(async () => void fireEvent.pointerEnter(row("footer")));
  heard.length = 0;
  // The row keeps its id, and it names a layer of another page now.
  await act(async () => show("second"));
  await act(async () => show("third"));
  assert.deepEqual(heard, ["second footer", "third footer"]);
});
