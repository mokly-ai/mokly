/**
 * A workspace shows an element selection: the canvas draws it on its frame
 * with an instance's marks, named by its tag and first class, the hover
 * outline stands on the frame under the pointer, Inspect's Selection section
 * shows the element with the chip of its holding component, which selects
 * that component, and the compact layout's pill names the element in
 * Inspect only. The page's elements are `main` (1), `div.toolbar` (2), `p`
 * (3), and `button.action` (4), by session id.
 */

import assert from "node:assert/strict";
import test from "node:test";

import { act, fireEvent, within } from "@testing-library/react";

import type { Box, InstanceBoxModel, MountedFrame } from "@mokly/frame";

import { flush } from "./data_fakes.js";
import { ACTION, TOOLBAR } from "./element_canvas_fixture.js";
import {
  ACTION_USE,
  FRAME_SIZE,
  renderElementWorkspace,
} from "./element_workspace_fixture.js";

/** The box model of every element: 100 by 40, with a left padding of 10. */
const MODEL: InstanceBoxModel = {
  box: { x: 10, y: 20, width: 100, height: 40 },
  border: { top: 1, right: 1, bottom: 1, left: 1 },
  padding: { top: 4, right: 6, bottom: 4, left: 10 },
};

/** The Action's box, which a hover over it carries. */
const ACTION_BOX: Box = { x: 5, y: 6, width: 70, height: 20 };

/** The box of an element in its frame's boundary list. */
const elementBox = (element: number): Box => ({
  x: element,
  y: 10,
  width: 15,
  height: 10,
});

const click = (key: string | null, element: number) => ({
  type: "click" as const,
  key,
  boxes: [],
  element,
});

const hover = (key: string, element: number, boxes: Box[]) => ({
  type: "hover" as const,
  key,
  boxes,
  element,
});

/** Measure each element with `MODEL` and with its box in the boundary list. */
function measured(mounted: MountedFrame) {
  mounted.elementBoxModel = async () => MODEL;
  mounted.listElementBoundaries = async (elements) =>
    elements.map((element) => ({ element, boxes: [elementBox(element)] }));
}

test("an element selected in Inspect draws an instance's marks on its frame, named by its tag and first class, with its size and left padding, and lights the frame's label", async (t) => {
  const workspace = await renderElementWorkspace(t, { shape: measured });
  const { container, emit, registry, session } = workspace;
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  emit(click(ACTION, 4));
  emit(click(ACTION, 4));
  await act(flush);
  const selection = within(container).getByRole("img", {
    name: "button.action selected, 100 by 40",
  });
  assert.equal(selection.dataset.canvasSelection, "element");
  assert.equal(
    selection.querySelector(".mbk-canvas-selection-name")?.textContent,
    "button.action",
  );
  assert.equal(
    selection.querySelector(".mbk-canvas-selection-pad")?.textContent,
    "10",
  );
  assert.equal(selection.style.getPropertyValue("--mbk-selection-x"), "10");
  assert.equal(workspace.seen.views?.frames[0]?.selected, true);
});

test("the hover outline stands on the frame under the pointer: the instance that a click there selects, then, once it is selected, its element", async (t) => {
  const workspace = await renderElementWorkspace(t, { shape: measured });
  const { container, emit, plan, registry, seen, session } = workspace;
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  emit(hover(ACTION, 4, [ACTION_BOX]));
  await act(flush);
  const outline = () =>
    container.querySelector<HTMLElement>("[data-canvas-hover]");
  assert.equal(outline()?.dataset.canvasHover, "instance");
  assert.equal(outline()?.textContent, "Action");
  assert.equal(
    outline()?.style.getPropertyValue("--mbk-selection-width"),
    "70",
  );
  emit(click(ACTION, 4));
  await act(flush);
  assert.equal(outline()?.dataset.canvasHover, "element");
  assert.equal(outline()?.textContent, "button.action");
  assert.equal(outline()?.style.getPropertyValue("--mbk-selection-x"), "4");
  // Another frame of the canvas draws neither the outline nor the selection.
  const elsewhere = { ...plan, key: `${plan.key}:elsewhere` };
  assert.equal(seen.views?.canvas.overlay?.(elsewhere, FRAME_SIZE), undefined);
});

test("Selection shows a selected element's holding component, frame, tag, classes, size, box model, and the line where its component is used, and an element outside every component names the entry", async (t) => {
  const workspace = await renderElementWorkspace(t, { shape: measured });
  const { emit, registry, seen, session } = workspace;
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  emit(click(ACTION, 4));
  emit(click(ACTION, 4));
  await act(flush);
  assert.deepEqual(seen.views?.details, {
    kind: "element",
    boxModel: { top: 4, right: 6, bottom: 4, left: 10, width: 82, height: 30 },
    classes: ["action"],
    frame: "Action · Light",
    holder: { kind: "instance", id: "save", title: "Action" },
    size: { width: 100, height: 40 },
    source: { kind: "use", path: ACTION_USE.path, line: ACTION_USE.line },
    tag: "button",
  });
  emit(click(null, 1));
  await act(flush);
  const details = seen.views?.details;
  assert.equal(details?.kind, "element");
  assert.deepEqual(details.holder, { kind: "entry", title: "Action" });
  assert.equal(details.tag, "main");
});

test("on the frame of another row of the variant set, an element outside every component names that row, with the entry's file as its source", async (t) => {
  const workspace = await renderElementWorkspace(t, {
    frame: "Default · Light",
    shape: measured,
  });
  const { emit, registry, seen, session } = workspace;
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  emit(click(null, 1));
  await act(flush);
  const details = seen.views?.details;
  assert.equal(details?.kind, "element");
  // The route stays on the Action, and the frame shows its `Default` row.
  assert.deepEqual(details.holder, { kind: "entry", title: "Default" });
  // Each row of the Action's set has the Action's file in the catalogue.
  assert.deepEqual(details.source, {
    kind: "entry",
    path: "packages/ui/src/action/index.mockup.tsx",
  });
});

test("the chip of an element's holding component selects the copy of that component that holds the element, and shows it in Selection", async (t) => {
  const workspace = await renderElementWorkspace(t, { shape: measured });
  const { container, emit, plan, registry, seen, session } = workspace;
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  // The paragraph that the entry passes into the Toolbar's slot.
  emit(click(TOOLBAR, 3));
  emit(click(TOOLBAR, 3));
  await act(flush);
  assert.deepEqual(workspace.selected(), {
    kind: "element",
    frame: plan.key,
    element: 3,
  });
  const reveal = seen.picks?.state.reveal ?? 0;
  const section = within(container).getByRole("region", { name: "Selection" });
  fireEvent.click(
    within(section).getByRole("button", { name: "Toolbar · top" }),
  );
  await act(flush);
  assert.deepEqual(workspace.selected(), {
    kind: "instance",
    frame: plan.key,
    key: TOOLBAR,
    copy: "r-0",
  });
  assert.equal(seen.picks?.state.reveal, reveal + 1);
});

test("on a phone, the pill names the selected element, its holder, and its left padding, and the holder's chip in the expanded panel sheet lowers the sheet to pan its selection", async (t) => {
  const workspace = await renderElementWorkspace(t, {
    narrow: true,
    shape: measured,
    wide: false,
  });
  const { container, emit, plan, registry, seen, session } = workspace;
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  emit(click(ACTION, 4));
  emit(click(ACTION, 4));
  await act(flush);
  fireEvent.click(
    within(container).getByRole("button", {
      name: "button.action in Action padding 10",
    }),
  );
  await act(flush);
  const store = seen.store;
  assert.equal(store?.state.sheet, "panel");
  act(() => store.setSheetExpanded(true));
  const section = within(container).getByRole("region", { name: "Selection" });
  fireEvent.click(
    within(section).getByRole("button", { name: "Action · save" }),
  );
  await act(flush);
  assert.deepEqual(workspace.selected(), {
    kind: "instance",
    frame: plan.key,
    key: ACTION,
    copy: "r-2",
  });
  assert.equal(seen.store?.state.sheetExpanded, false);
});

test("on a phone, the pill of an element that Inspect selected shows in Inspect only, and Browse, also in a compare mode, keeps the selection without a pill", async (t) => {
  const workspace = await renderElementWorkspace(t, {
    narrow: true,
    shape: measured,
    wide: false,
  });
  const { container, emit, plan, registry, seen, session } = workspace;
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  emit(click(ACTION, 4));
  emit(click(ACTION, 4));
  await act(flush);
  // The checks compare the pill's text and whether the views give a pill,
  // not the pill's element: a failure message that inspects a rendered
  // element or node walks the whole tree and runs out of memory.
  const pill = () =>
    container.querySelector("[data-selection-pill]")?.textContent ?? null;
  assert.equal(pill(), "button.action in Action padding 10");
  for (const tab of ["browse", "compare"] as const) {
    workspace.showTab(tab);
    await act(flush);
    assert.equal(pill(), null, tab);
    assert.equal(seen.views?.pill === null, true, tab);
    assert.deepEqual(
      workspace.selected(),
      { kind: "element", frame: plan.key, element: 4 },
      tab,
    );
  }
  workspace.showTab("inspect");
  await act(flush);
  assert.equal(pill(), "button.action in Action padding 10");
});
