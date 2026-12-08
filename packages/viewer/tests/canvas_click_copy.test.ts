import assert from "node:assert/strict";
import { test } from "node:test";

import { clickCopy, clickedCopy } from "../src/shell/canvas_click_copy.js";
import { canvasClickSelection } from "../src/shell/canvas_click_selection.js";

import { BADGE, copiesFrame } from "./copies_fixture.js";
import { elementMap, inst, ranges, slotOf } from "./layers_fixture.js";
import { GALLERY } from "./layers_pages_fixture.js";

const gallery = { map: GALLERY.map, ranges: GALLERY.usage.ranges };

test("a click gives the copy that holds the clicked element", () => {
  assert.equal(clickCopy({ ...gallery, key: "badge", element: 4 }), "r-6");
  assert.equal(clickCopy({ ...gallery, key: "badge", element: 2 }), "r-3");
  // A click on the Frame's own element gives the Frame's only copy.
  assert.equal(clickCopy({ ...gallery, key: "frame", element: 3 }), "r-4");
  assert.deepEqual(
    canvasClickSelection({
      frame: "desktop-light",
      selected: undefined,
      key: "badge",
      element: 4,
      ...gallery,
    }),
    { kind: "instance", frame: "desktop-light", key: "badge", copy: "r-6" },
  );
});

test("a click on the text of a copy that holds no element gives the copy that lies directly in the clicked element", () => {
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
  const text = {
    ranges: textRanges,
    map: elementMap(
      textRanges,
      [
        ["article.card", null, 0],
        ["div.panel", 0, 1],
        ["div.frame", 0, 4],
      ],
      { 2: [1, 0], 3: [1, 0], 5: [2, 0], 6: [2, 0] },
    ),
  };
  assert.equal(clickCopy({ ...text, key: "badge", element: 2 }), "r-6");
  assert.equal(clickCopy({ ...text, key: "badge", element: 1 }), "r-3");
  // A click on an element that no copy lies directly in gives the first copy.
  assert.equal(clickCopy({ ...text, key: "badge", element: 0 }), "r-3");
});

test("two copies in one element, and a click without an element, give the first copy", () => {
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
    map: elementMap(twiceRanges, [["div.toolbar", null, 0]], {
      1: [0, 0],
      2: [0, 0],
      3: [0, 0],
      4: [0, 0],
    }),
  };
  assert.equal(clickCopy({ ...twice, key: "badge", element: 0 }), "r-2");
  assert.equal(
    clickCopy({ ...gallery, key: "badge", element: undefined }),
    "r-3",
  );
  assert.equal(
    clickCopy({
      map: undefined,
      ranges: gallery.ranges,
      key: "badge",
      element: 4,
    }),
    "r-3",
  );
});

test("a click on a frame whose element state is not ready gives the first copy, and a checked frame gives the copy that holds the element", async () => {
  const { registry, session } = copiesFrame();
  assert.equal(registry.elements.getState(session).kind, "idle");
  assert.equal(clickedCopy(registry, session, BADGE, 4), "r-3");
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  assert.equal(clickedCopy(registry, session, BADGE, 4), "r-6");
  assert.equal(clickedCopy(undefined, session, BADGE, 4), "r-3");
});
