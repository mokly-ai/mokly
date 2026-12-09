/**
 * Inspect's Layers tree in a workspace: a press on an element row selects
 * the element, shows it in Selection, and scrolls the frame's page to it;
 * the row under the pointer outlines what its press selects; and while the
 * frame's element details load, the head says so and the tree lists the
 * component rows alone, whose press selects at once, until the check passes
 * and the element rows join, or fails and the rows stay.
 */

import assert from "node:assert/strict";
import test from "node:test";

import { act, fireEvent, within } from "@testing-library/react";

import type { Box, MountedFrame } from "@mokly/frame";

import { flush } from "./data_fakes.js";
import { ACTION, TOOLBAR } from "./element_canvas_fixture.js";
import { renderElementWorkspace } from "./element_workspace_fixture.js";
import { deferred } from "./frame_inspection_fixture.js";

const LOADING = "Loading element details…";
const UNAVAILABLE = "Element details aren’t available for this frame.";

/** The boxes of the Toolbar and the Action in the frame's boundary list. */
const TOOLBAR_BOX: Box = { x: 0, y: 0, width: 300, height: 200 };
const ACTION_BOX: Box = { x: 5, y: 6, width: 70, height: 20 };

/** The box of an element in its frame's boundary list. */
const elementBox = (element: number): Box => ({
  x: element,
  y: 10,
  width: 15,
  height: 10,
});

/** Measure the page, and record each scroll of the page to an element. */
function measured(scrolls: number[]) {
  return (mounted: MountedFrame) => {
    mounted.listElementBoundaries = async (elements) =>
      elements.map((element) => ({ element, boxes: [elementBox(element)] }));
    mounted.listInstanceBoundaries = async () => [
      { key: TOOLBAR, ranges: [{ id: "r-0", boxes: [TOOLBAR_BOX] }] },
      { key: ACTION, ranges: [{ id: "r-2", boxes: [ACTION_BOX] }] },
    ];
    mounted.scrollToElement = async (element) => {
      scrolls.push(element);
    };
  };
}

/** What the tree and the canvas of a workspace show, and the reader's input. */
function reader(container: HTMLElement) {
  const tree = () => within(container).getByRole("region", { name: "Layers" });
  const row = (name: string) => within(tree()).getByRole("treeitem", { name });
  const input = async (event: () => void) => {
    await act(async () => {
      event();
      await flush();
    });
  };
  return {
    /** The names of the shown rows, in order. */
    rows: () =>
      within(tree())
        .queryAllByRole("treeitem")
        .map((item) => item.textContent),
    marked: () =>
      within(tree()).queryByRole("treeitem", { selected: true })?.textContent,
    head: () => tree().querySelector(".mbk-layers-head")?.textContent,
    /** Whether Selection shows `text` below its head. */
    note: (text: string) =>
      within(
        within(container).getByRole("region", { name: "Selection" }),
      ).queryByText(text) !== null,
    open: (name: string) =>
      input(() => {
        const disclosure = row(name).querySelector("[data-layer-disclosure]");
        assert.ok(disclosure, name);
        fireEvent.click(disclosure);
      }),
    press: (name: string) => input(() => fireEvent.click(row(name))),
    enter: (name: string) => input(() => fireEvent.pointerEnter(row(name))),
    leave: (name: string) => input(() => fireEvent.pointerLeave(row(name))),
    /** The hover outline on the canvas: its kind, its name, and its x. */
    outline: () => {
      const outline = container.querySelector<HTMLElement>(
        "[data-canvas-hover]",
      );
      return outline
        ? [
            outline.dataset.canvasHover,
            outline.textContent,
            outline.style.getPropertyValue("--mbk-selection-x"),
          ]
        : undefined;
    },
  };
}

test("a press on an element row selects the element on the tree's frame, shows it in Selection, and scrolls the frame's page to it", async (t) => {
  const scrolls: number[] = [];
  const workspace = await renderElementWorkspace(t, {
    shape: measured(scrolls),
  });
  const { container, plan, registry, seen, session } = workspace;
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  await act(flush);
  const layers = reader(container);
  // The default depth opens the paths down to the outermost component.
  assert.deepEqual(layers.rows(), ["main", "Toolbar · top"]);
  await layers.open("Toolbar · top");
  await layers.open("Action · save");
  const reveal = seen.picks?.state.reveal ?? 0;
  await layers.press("button.action");
  assert.deepEqual(workspace.selected(), {
    kind: "element",
    frame: plan.key,
    element: 3,
  });
  assert.deepEqual(scrolls, [3]);
  assert.equal(seen.picks?.state.reveal, reveal + 1);
  assert.equal(layers.marked(), "button.action");
  assert.equal(seen.views?.details.kind, "element");
});

test("the row under the pointer outlines what its press selects, and no outline shows for a slot row or for the selection", async (t) => {
  const workspace = await renderElementWorkspace(t, { shape: measured([]) });
  const { container, registry, session } = workspace;
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  await act(flush);
  const layers = reader(container);
  await layers.enter("Toolbar · top");
  assert.deepEqual(layers.outline(), ["instance", "Toolbar", "0"]);
  await layers.leave("Toolbar · top");
  assert.equal(layers.outline(), undefined);
  await layers.open("Toolbar · top");
  await layers.open("Action · save");
  await layers.enter("button.action");
  assert.deepEqual(layers.outline(), ["element", "button.action", "3"]);
  await layers.leave("button.action");
  await layers.enter("children · from Action");
  assert.equal(layers.outline(), undefined);
  await layers.leave("children · from Action");
  // A press would select what is selected already.
  await layers.press("Action · save");
  await layers.enter("Action · save");
  assert.equal(layers.outline(), undefined);
  await layers.enter("Toolbar · top");
  assert.deepEqual(layers.outline(), ["instance", "Toolbar", "0"]);
});

test("the compact layout draws no outline for the row under the pointer", async (t) => {
  const workspace = await renderElementWorkspace(t, {
    narrow: true,
    shape: measured([]),
    wide: false,
  });
  const { container, registry, session } = workspace;
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  await act(flush);
  const layers = reader(container);
  await layers.enter("Toolbar · top");
  assert.equal(layers.outline(), undefined);
});

test("while element details load, the head and Selection say so, the component rows stand alone and select at once, and the element rows join when the check passes", async (t) => {
  const check = deferred<void>();
  const workspace = await renderElementWorkspace(t, {
    check: () => check.promise,
    shape: measured([]),
  });
  const { container, plan, registry, session } = workspace;
  const prepared = registry.elements.prepare(session);
  await act(flush);
  const layers = reader(container);
  const count = "2 instances · 2 components";
  assert.equal(layers.head(), `Layers Action · Light${count}${LOADING}`);
  assert.equal(layers.note(LOADING), true);
  assert.deepEqual(layers.rows(), ["Toolbar · top"]);
  await layers.press("Toolbar · top");
  assert.deepEqual(workspace.selected(), {
    kind: "instance",
    frame: plan.key,
    key: TOOLBAR,
    copy: "r-0",
  });
  // The selection opens its own row, which holds the Action.
  assert.deepEqual(layers.rows(), ["Toolbar · top", "Action · save"]);
  check.resolve();
  assert.equal((await prepared).kind, "ready");
  await act(flush);
  assert.equal(layers.head(), `Layers Action · Light${count}`);
  assert.equal(layers.note(LOADING), false);
  // The element rows join, open on the selection's path and its own row.
  assert.deepEqual(layers.rows(), [
    "main",
    "Toolbar · top",
    "div.toolbar",
    "children · from Action",
    "p",
    "Action · save",
  ]);
  assert.equal(layers.marked(), "Toolbar · top");
});

test("when the loading line ends without element details, the unavailable line replaces it and the component rows stay", async (t) => {
  const check = deferred<void>();
  const workspace = await renderElementWorkspace(t, {
    check: () => check.promise,
    shape: measured([]),
  });
  const { container, registry, session } = workspace;
  const prepared = registry.elements.prepare(session);
  await act(flush);
  const layers = reader(container);
  await layers.open("Toolbar · top");
  assert.deepEqual(layers.rows(), ["Toolbar · top", "Action · save"]);
  check.reject(new Error("The page changed."));
  assert.equal((await prepared).kind, "unavailable");
  await act(flush);
  assert.equal(
    layers.head(),
    `Layers Action · Light2 instances · 2 components${UNAVAILABLE}`,
  );
  assert.deepEqual(layers.rows(), ["Toolbar · top", "Action · save"]);
});
