/**
 * The copy that a canvas click gives an instance with copies, whether the
 * click names it, and what a click selects when the selected instance has
 * copies: a click on another copy selects that copy first where the click
 * names its copy, a click that names none never moves the selection, and a
 * selection on another frame counts as no selection.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { clickCopy } from "../src/shell/canvas_click_copy.js";
import { canvasClickSelection } from "../src/shell/canvas_click_selection.js";
import type { CanvasSelected } from "../src/shell/canvas_selection.js";

import {
  elementLayers,
  inst,
  pageLayers,
  ranges,
  readyUsage,
  slotOf,
} from "./layers_fixture.js";
import { GALLERY } from "./layers_pages_fixture.js";

// The Gallery's layers have the session ids 1 to 5 in tree order: the Card's
// `article`, the Panel's `div`, the first `b`, the Frame's `div`, and the
// later `b`.
const gallery = {
  layers: pageLayers(GALLERY.usage, GALLERY.list),
  ranges: GALLERY.usage.ranges,
};
const frame = "desktop-light";
/** A click on the frame in Inspect, while no inspection claims the frames. */
const inspect = { frame, mode: "inspect", claim: undefined } as const;

const named = (copy: string) => ({ copy, named: true });
const fallback = (copy: string) => ({ copy, named: false });
const badge = (copy: string): CanvasSelected => ({
  kind: "instance",
  frame,
  key: "badge",
  copy,
});

// The Toolbar renders its slot twice in one element.
const twiceRanges = ranges(
  [inst("toolbar")],
  [slotOf("children"), 0],
  [inst("badge"), 1],
  [slotOf("children"), 0],
  [inst("badge"), 3],
);
const twice = {
  ranges: twiceRanges,
  layers: pageLayers(
    readyUsage({ instances: [], ranges: twiceRanges }),
    elementLayers(twiceRanges, [["div.toolbar", null, 0]], {
      1: [0, 0],
      2: [0, 0],
      3: [0, 0],
      4: [0, 0],
    }),
  ),
};

test("a click names the copy that holds the clicked element", () => {
  assert.deepEqual(
    clickCopy({ ...gallery, key: "badge", element: 5 }),
    named("r-6"),
  );
  assert.deepEqual(
    clickCopy({ ...gallery, key: "badge", element: 3 }),
    named("r-3"),
  );
  // A click on the Frame's own element names the Frame's only copy.
  assert.deepEqual(
    clickCopy({ ...gallery, key: "frame", element: 4 }),
    named("r-4"),
  );
  assert.deepEqual(
    canvasClickSelection({
      ...inspect,
      selected: undefined,
      key: "badge",
      element: 5,
      ...gallery,
    }),
    badge("r-6"),
  );
});

test("a click on the text of a copy names the one copy that lies directly in the clicked element", () => {
  // A copy that holds elements lies directly in the parent of its first
  // element: the Frame's `div` holds the `b` of the later Badge copy.
  assert.deepEqual(
    clickCopy({ ...gallery, key: "badge", element: 4 }),
    named("r-6"),
  );
  // The Badge renders only text, once in the Panel and once in the Frame.
  const textRanges = ranges(
    [inst("card")],
    [inst("panel"), 0],
    [slotOf("panel-children"), 1],
    [inst("badge"), 2],
    [inst("frame"), 0],
    [slotOf("frame-children"), 4],
    [inst("badge"), 5],
  );
  // The `article`, the Panel's `div`, and the Frame's `div` have the session
  // ids 1 to 3.
  const text = {
    ranges: textRanges,
    layers: pageLayers(
      readyUsage({ instances: [], ranges: textRanges }),
      elementLayers(
        textRanges,
        [
          ["article.card", null, 0],
          ["div.panel", 0, 1],
          ["div.frame", 0, 4],
        ],
        { 2: [1, 0], 3: [1, 0], 5: [2, 0], 6: [2, 0] },
      ),
    ),
  };
  assert.deepEqual(
    clickCopy({ ...text, key: "badge", element: 3 }),
    named("r-6"),
  );
  assert.deepEqual(
    clickCopy({ ...text, key: "badge", element: 2 }),
    named("r-3"),
  );
  // A click on an element that no copy lies directly in names no copy.
  assert.deepEqual(
    clickCopy({ ...text, key: "badge", element: 1 }),
    fallback("r-3"),
  );
});

test("two copies in one element, and a click without an element or listed layers, name no copy and fall back to the first copy", () => {
  assert.deepEqual(
    clickCopy({ ...twice, key: "badge", element: 1 }),
    fallback("r-2"),
  );
  assert.deepEqual(
    clickCopy({ ...gallery, key: "badge", element: undefined }),
    fallback("r-3"),
  );
  assert.deepEqual(
    clickCopy({
      layers: undefined,
      ranges: gallery.ranges,
      key: "badge",
      element: 5,
    }),
    fallback("r-3"),
  );
});

test("a click in another copy of the selected instance selects that copy first, with the instance or an element of it selected", () => {
  const click = (selected: CanvasSelected, element: number) =>
    canvasClickSelection({
      ...inspect,
      ...gallery,
      selected,
      key: "badge",
      element,
    });
  // The later copy holds the second `b`, and its text lies in the Frame's
  // `div`.
  assert.deepEqual(click(badge("r-3"), 5), badge("r-6"));
  assert.deepEqual(click(badge("r-3"), 4), badge("r-6"));
  assert.deepEqual(
    click({ kind: "element", frame, element: 3 }, 5),
    badge("r-6"),
  );
  // The next click in the selected copy selects its element, and a click on
  // its text, in the Frame's `div`, keeps the selection.
  assert.deepEqual(click(badge("r-6"), 5), {
    kind: "element",
    frame,
    element: 5,
  });
  assert.equal(click(badge("r-6"), 4), undefined);
});

test("a selection on another frame is no selection for a click: a click on the same copy of the same key selects that copy on the click's frame", () => {
  // The Badge's first copy holds the element with session id 3 on each frame.
  const mobile: CanvasSelected = {
    kind: "instance",
    frame: "mobile-light",
    key: "badge",
    copy: "r-3",
  };
  assert.deepEqual(
    canvasClickSelection({
      ...inspect,
      ...gallery,
      selected: mobile,
      key: "badge",
      element: 3,
    }),
    badge("r-3"),
  );
});

test("a click that names no copy counts by its key alone, so its fallback to the first copy never moves the selected copy", () => {
  // Without listed layers, a click in the selected later copy names none.
  assert.equal(
    canvasClickSelection({
      ...inspect,
      ranges: gallery.ranges,
      layers: undefined,
      selected: badge("r-6"),
      key: "badge",
      element: 5,
    }),
    undefined,
  );
  // Both copies of the Toolbar's slot lie directly in its `div`, so a click
  // on the text of the selected later copy names neither.
  assert.equal(
    canvasClickSelection({
      ...inspect,
      ...twice,
      selected: badge("r-4"),
      key: "badge",
      element: 1,
    }),
    undefined,
  );
});
