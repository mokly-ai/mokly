/**
 * What the hover outline shows at the pointer, under the element selection's
 * "Escape And Hover" and the element pick of the host features: what a click
 * at that point would select in Inspect, also another copy of the selected
 * instance, nothing where the click would keep the selection, the same copy
 * on another frame than the selection's, and during a host's element pick the
 * element under the pointer in every tab.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { canvasHoverTarget } from "../src/shell/canvas_hover.js";
import type { CanvasSelected } from "../src/shell/canvas_selection.js";

import { listedPage, pageLayers } from "./layers_fixture.js";
import { GALLERY } from "./layers_pages_fixture.js";

// A Toolbar whose slot holds an Action that the entry writes, with the
// session ids `main` (1), the Toolbar's `div.toolbar` (2), the slot's `p`
// (3), and the Action's `button.action` (4).
const { list, usage } = listedPage();
const layers = pageLayers(usage, list);
const galleryLayers = pageLayers(GALLERY.usage, GALLERY.list);
const [toolbar, action] = usage.instances.map(({ key }) => key) as [
  string,
  string,
];
const frame = "desktop-light";
const base = {
  frame,
  selected: undefined as CanvasSelected | undefined,
  layers,
  ranges: usage.ranges,
  mode: "inspect" as const,
  wide: true,
  claim: undefined,
  elementPick: false,
};
const toolbarCopy = { kind: "instance", frame, key: toolbar, copy: "r-0" };
const actionCopy = { kind: "instance", frame, key: action, copy: "r-2" };
const element = (number: number) => ({
  kind: "element",
  frame,
  element: number,
});

test("in Inspect the outline shows what a click would select: the component under the pointer, then an element that it holds, and nothing where the click keeps the selection", () => {
  const hover = (
    key: string | null,
    number: number | undefined,
    selected?: CanvasSelected,
  ) => canvasHoverTarget({ ...base, key, element: number, selected });
  assert.deepEqual(hover(toolbar, 2), toolbarCopy);
  const selected = toolbarCopy as CanvasSelected;
  assert.deepEqual(hover(toolbar, 2, selected), element(2));
  assert.deepEqual(hover(action, 4, selected), actionCopy);
  // The Toolbar's own text stands in `main`, which the Toolbar does not
  // hold, so a click there keeps the selection.
  assert.equal(hover(toolbar, 1, selected), undefined);
  // A click on what is selected already changes nothing.
  assert.equal(hover(toolbar, 2, element(2) as CanvasSelected), undefined);
  // The paragraph in the Toolbar's slot belongs to the Toolbar.
  assert.deepEqual(hover(toolbar, 3, selected), element(3));
  assert.deepEqual(hover(null, 1), element(1));
  // Without listed layers, a click outside every component selects nothing.
  assert.equal(
    canvasHoverTarget({ ...base, key: null, element: 1, layers: undefined }),
    undefined,
  );
});

test("over another copy of the selected instance the outline shows that copy, and over the selected copy its element", () => {
  const badge = (copy: string) =>
    ({ kind: "instance", frame, key: "badge", copy }) as const;
  const hover = (
    selected: CanvasSelected,
    number: number,
    claim?: "workspace",
  ) =>
    canvasHoverTarget({
      ...base,
      layers: galleryLayers,
      ranges: GALLERY.usage.ranges,
      key: "badge",
      element: number,
      selected,
      claim,
    });
  // The Badge's first copy holds the session id 3, and its later copy 5.
  assert.deepEqual(hover(badge("r-3"), 5), badge("r-6"));
  assert.deepEqual(hover(badge("r-6"), 5), element(5));
  // Under Highlight components, the outline over the selected copy shows
  // none, and over the other copy that copy.
  assert.equal(hover(badge("r-6"), 5, "workspace"), undefined);
  assert.deepEqual(hover(badge("r-6"), 3, "workspace"), badge("r-3"));
});

test("a selection on another frame is no selection for the outline: over the same copy of the same key it shows that copy on the hover's frame", () => {
  // The Badge's first copy holds the session id 3 on each frame.
  const mobile: CanvasSelected = {
    kind: "instance",
    frame: "mobile-light",
    key: "badge",
    copy: "r-3",
  };
  assert.deepEqual(
    canvasHoverTarget({
      ...base,
      layers: galleryLayers,
      ranges: GALLERY.usage.ranges,
      key: "badge",
      element: 3,
      selected: mobile,
    }),
    { kind: "instance", frame, key: "badge", copy: "r-3" },
  );
});

test("no outline shows outside Inspect or in the compact layout, under Highlight components it shows the highlighted component under the pointer, never an element, and a host's instance highlight keeps the outline of Inspect", () => {
  const over = { ...base, key: toolbar, element: 2 };
  for (const mode of ["browse", "changes"] as const)
    assert.equal(canvasHoverTarget({ ...over, mode }), undefined, mode);
  assert.equal(canvasHoverTarget({ ...over, wide: false }), undefined);
  // The host's highlight leaves the clicks of Inspect as they are, so the
  // outline over the selected Toolbar shows the element that it holds.
  assert.deepEqual(
    canvasHoverTarget({
      ...over,
      claim: "highlight",
      selected: toolbarCopy as CanvasSelected,
    }),
    element(2),
  );
  const highlight = { ...over, claim: "workspace" as const };
  assert.deepEqual(
    canvasHoverTarget({ ...highlight, selected: element(2) as CanvasSelected }),
    toolbarCopy,
  );
  assert.equal(
    canvasHoverTarget({
      ...highlight,
      selected: toolbarCopy as CanvasSelected,
    }),
    undefined,
  );
  assert.equal(
    canvasHoverTarget({ ...highlight, key: null, element: 1 }),
    undefined,
  );
});

test("during a host pick only an element pick shows an outline: the element under the pointer, in every tab, but not in the compact layout", () => {
  const pick = {
    ...base,
    key: toolbar,
    element: 2,
    claim: "pick" as const,
    elementPick: true,
  };
  for (const mode of ["browse", "inspect", "changes"] as const)
    assert.deepEqual(canvasHoverTarget({ ...pick, mode }), element(2), mode);
  assert.deepEqual(
    canvasHoverTarget({ ...pick, selected: element(2) as CanvasSelected }),
    element(2),
  );
  assert.equal(canvasHoverTarget({ ...pick, element: undefined }), undefined);
  assert.equal(canvasHoverTarget({ ...pick, element: 9 }), undefined);
  assert.equal(canvasHoverTarget({ ...pick, wide: false }), undefined);
  // An instance pick keeps its own presentation, and the canvas's own
  // outline does not show during any pick.
  assert.equal(canvasHoverTarget({ ...pick, elementPick: false }), undefined);
});
