import assert from "node:assert/strict";
import { test } from "node:test";

import {
  elementLayers,
  inst,
  instance,
  ranges,
  readyUsage,
  slot,
  slotOf,
  type PageElement,
  type PagePlace,
} from "./layers_fixture.js";
import { allRows, treeOf } from "./layers_pages_fixture.js";

/** A page of top-level instances, each a Note whose id is its letter. */
function notesPage(
  ids: readonly string[],
  elements: readonly PageElement[],
  places: Readonly<Record<number, PagePlace>>,
) {
  const pageRanges = ranges(...ids.map((id) => [inst(id)] as const));
  return {
    usage: readyUsage({
      instances: ids.map((id) => instance(id, "components/note", id)),
      ranges: pageRanges,
    }),
    list: elementLayers(pageRanges, elements, places),
  };
}

test("a region without elements stands at its place inside the region around it, after that region's elements", () => {
  // The Toolbar's slot holds a paragraph and then a Spinner that renders
  // nothing, before the Toolbar's own span. The Spinner's component has no
  // title, so its row names the component id.
  const pageRanges = ranges(
    [inst("toolbar")],
    [slotOf("toolbar-children"), 0],
    [inst("spinner"), 1],
  );
  const page = {
    usage: readyUsage({
      instances: [
        instance("spinner", "components/spinner", "busy"),
        instance("toolbar", "components/toolbar", "top"),
      ],
      slots: [slot("toolbar-children", "toolbar", "children")],
      ranges: pageRanges,
    }),
    list: elementLayers(
      pageRanges,
      [
        ["div.toolbar", null, 0],
        ["p", 0, 1],
        ["span", 0, 0],
      ],
      { 2: [0, 1] },
    ),
  };
  assert.deepEqual(allRows(treeOf(page)), [
    "▾ Toolbar · top (r-0)",
    "  ▾ div.toolbar (1)",
    "    ▾ children · from Welcome (r-1)",
    "      · p (2)",
    "      · components/spinner · busy (r-2)",
    "    · span (3)",
  ]);
});

test("empty regions at the first position of two elements, and at the start of body, stand before the first child of their own parent", () => {
  const twoParents = notesPage(
    ["a", "b"],
    [
      ["div.one", null, null],
      ["span", 0, null],
      ["div.two", null, null],
      ["span", 2, null],
    ],
    { 0: [0, 0], 1: [2, 0] },
  );
  assert.deepEqual(allRows(treeOf(twoParents)), [
    "▾ div.one (1)",
    "  · Note · a (r-0)",
    "  · span (2)",
    "▾ div.two (3)",
    "  · Note · b (r-1)",
    "  · span (4)",
  ]);
  const bodyStart = notesPage(
    ["a"],
    [
      ["main", null, null],
      ["footer", null, null],
    ],
    { 0: [null, 0] },
  );
  assert.deepEqual(allRows(treeOf(bodyStart)), [
    "· Note · a (r-0)",
    "· main (1)",
    "· footer (2)",
  ]);
});

test("an instance that renders nothing at the end of an element with children stands after those children", () => {
  const sectionEnd = notesPage(
    ["a"],
    [
      ["section", null, null],
      ["p", 0, null],
      ["footer", null, null],
    ],
    { 0: [0, 1] },
  );
  assert.deepEqual(allRows(treeOf(sectionEnd)), [
    "▾ section (1)",
    "  · p (2)",
    "  · Note · a (r-0)",
    "· footer (3)",
  ]);
});

test("a list that breaks a rule that the viewer does not check still gives a finite tree with every row", () => {
  // The outer region holds its element through the inner region, but the
  // frame gave it a place inside that element. The inner row then stands
  // under the element that holds its place, as the outer row joins later.
  const outerRanges = ranges([inst("outer")], [inst("inner"), 0]);
  const broken = {
    usage: readyUsage({
      instances: [
        instance("inner", "components/badge", "in", "outer"),
        instance("outer", "components/card", "out"),
      ],
      ranges: outerRanges,
    }),
    list: elementLayers(
      outerRanges,
      [
        ["article", null, null],
        ["b", 0, 1],
      ],
      { 0: [1, 0] },
    ),
  };
  assert.deepEqual(allRows(treeOf(broken)), [
    "▾ article (1)",
    "  ▾ Badge · in (r-1)",
    "    ▾ b (2)",
    "      · Card · out (r-0)",
  ]);
  // A region with neither an element nor a place stands at the end.
  const lost = notesPage(
    ["a", "b"],
    [
      ["main", null, 1],
      ["p", null, null],
    ],
    {},
  );
  assert.deepEqual(allRows(treeOf(lost)), [
    "▾ Note · b (r-1)",
    "  · main (1)",
    "· p (2)",
    "· Note · a (r-0)",
  ]);
});
