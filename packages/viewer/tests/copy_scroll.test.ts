import assert from "node:assert/strict";
import { test } from "node:test";

import type { ComponentRangeRecord } from "@mokly/model";

import { copyScrollTarget, scrollToCopy } from "../src/shell/copy_scroll.js";

import { BADGE, copiesFrame } from "./copies_fixture.js";
import {
  elementLayers,
  inst,
  pageLayers,
  ranges,
  readyUsage,
  slotOf,
  type PageElement,
  type PagePlace,
} from "./layers_fixture.js";
import { GALLERY } from "./layers_pages_fixture.js";

/** The viewer's table of a page's layers, for its ranges alone. */
const layersOf = (
  pageRanges: ComponentRangeRecord[],
  elements: readonly PageElement[],
  places: Readonly<Record<number, PagePlace>> = {},
) =>
  pageLayers(
    readyUsage({ instances: [], ranges: pageRanges }),
    elementLayers(pageRanges, elements, places),
  );

// The Tabs render their slot four times, so its Note, which renders only
// text, has a copy in each pane: at the start of the first pane, between the
// second pane's two elements, after the third pane's elements, and in the
// empty fourth pane. The elements have the session ids 1 to 10.
const tabsRanges = ranges(
  [inst("tabs")],
  [slotOf("panes"), 0],
  [inst("note"), 1],
  [slotOf("panes"), 0],
  [inst("note"), 3],
  [slotOf("panes"), 0],
  [inst("note"), 5],
  [slotOf("panes"), 0],
  [inst("note"), 7],
);
const tabs = {
  ranges: tabsRanges,
  layers: layersOf(
    tabsRanges,
    [
      ["section.tabs", null, 0],
      ["div.one", 0, 0],
      ["span", 1, 0],
      ["div.two", 0, 0],
      ["span", 3, 0],
      ["em", 3, 0],
      ["div.three", 0, 0],
      ["span", 6, 0],
      ["em", 6, 0],
      ["div.four", 0, 0],
    ],
    {
      1: [1, 0],
      2: [1, 0],
      3: [3, 1],
      4: [3, 1],
      5: [6, 2],
      6: [6, 2],
      7: [9, 0],
      8: [9, 0],
    },
  ),
};
const note = (copy: string) => copyScrollTarget({ ...tabs, key: "note", copy });

test("a later copy without elements scrolls to the element after its place, else the element before it, else its parent element", () => {
  assert.deepEqual(note("r-4"), { kind: "element", element: 6 });
  assert.deepEqual(note("r-6"), { kind: "element", element: 9 });
  assert.deepEqual(note("r-8"), { kind: "element", element: 10 });
  // A body without a child with a layer gives no element, so the scroll goes
  // by key.
  const emptyRanges = ranges([inst("note")], [inst("note")]);
  const empty = {
    ranges: emptyRanges,
    layers: layersOf(emptyRanges, [], { 0: [null, 0], 1: [null, 0] }),
  };
  assert.deepEqual(copyScrollTarget({ ...empty, key: "note", copy: "r-1" }), {
    kind: "key",
  });
});

test("a later copy with elements scrolls to its first element", () => {
  assert.deepEqual(
    copyScrollTarget({
      layers: pageLayers(GALLERY.usage, GALLERY.list),
      ranges: GALLERY.usage.ranges,
      key: "badge",
      copy: "r-6",
    }),
    { kind: "element", element: 5 },
  );
});

test("the first copy, a key with one range, and a frame without element details scroll by key", () => {
  assert.deepEqual(note("r-2"), { kind: "key" });
  assert.deepEqual(copyScrollTarget({ ...tabs, key: "tabs", copy: "r-0" }), {
    kind: "key",
  });
  assert.deepEqual(
    copyScrollTarget({
      layers: undefined,
      ranges: tabsRanges,
      key: "note",
      copy: "r-4",
    }),
    { kind: "key" },
  );
});

test("the scroll to a chosen copy goes by element on a frame with listed layers, and by key for the first copy and before the first list", async () => {
  const { registry, session, keyScrolls, elementScrolls } = copiesFrame();
  await scrollToCopy(registry, session, BADGE, "r-6");
  assert.deepEqual([keyScrolls, elementScrolls], [[BADGE], []]);
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  await scrollToCopy(registry, session, BADGE, "r-6");
  await scrollToCopy(registry, session, BADGE, "r-3");
  // The later copy's `b` has the session id 5.
  assert.deepEqual([keyScrolls, elementScrolls], [[BADGE, BADGE], [5]]);
});

test("a later copy that holds elements only through a region inside it scrolls to the first element of that region", () => {
  // The Card renders its slot twice, and each Badge copy renders only an Icon.
  const wrapRanges = ranges(
    [inst("card")],
    [slotOf("children"), 0],
    [inst("badge"), 1],
    [inst("icon"), 2],
    [slotOf("children"), 0],
    [inst("badge"), 4],
    [inst("icon"), 5],
  );
  const layers = layersOf(wrapRanges, [
    ["article", null, 0],
    ["i", 0, 3],
    ["i", 0, 6],
  ]);
  assert.deepEqual(
    copyScrollTarget({ layers, ranges: wrapRanges, key: "badge", copy: "r-5" }),
    { kind: "element", element: 3 },
  );
});

test("the scroll to the copy of an instance that the frame cannot name rejects with missing-instance", async () => {
  const { registry, session, keyScrolls } = copiesFrame();
  await assert.rejects(scrollToCopy(registry, session, "f".repeat(64), "r-3"), {
    code: "missing-instance",
  });
  assert.deepEqual(keyScrolls, []);
});
