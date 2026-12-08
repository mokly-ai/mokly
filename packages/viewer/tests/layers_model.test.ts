import assert from "node:assert/strict";
import { test } from "node:test";

import type { CanvasSelected } from "../src/shell/canvas_selection.js";
import type { FrameElementState } from "../src/shell/frame_element_session.js";
import { layersModel } from "../src/shell/layers_model.js";
import { DEFAULT_OPEN_ROWS } from "../src/shell/layers_open_rows.js";
import {
  layersPath,
  layersRows,
  type LayersRow,
} from "../src/shell/layers_rows.js";

import {
  elementMap,
  inst,
  instance,
  ranges,
  readyUsage,
  root,
  slot,
  slotOf,
} from "./layers_fixture.js";
import {
  checked,
  GALLERY,
  lines,
  TITLES,
  treeOf,
  WELCOME,
} from "./layers_pages_fixture.js";

const frame = "desktop-light";

/** Every row of a tree, with each row that holds rows open. */
function openRows(tree: ReturnType<typeof treeOf>): LayersRow[] {
  let state = DEFAULT_OPEN_ROWS;
  for (;;) {
    const rows = layersRows(tree, state, undefined);
    const open = new Set(rows.map(({ id }) => id));
    if (open.size === state.open.size) return rows;
    state = { ...DEFAULT_OPEN_ROWS, open };
  }
}
const allRows = (tree: ReturnType<typeof treeOf>) => lines(openRows(tree));

test("each row stands under the innermost row that holds it, with slot content below a slot row that names its writer", () => {
  assert.deepEqual(allRows(treeOf(WELCOME)), [
    "▾ main.page (0)",
    "  ▾ header (1)",
    "    ▾ Toolbar · top (r-0)",
    "      ▾ div.toolbar (2)",
    "        · span.label (3)",
    "        ▾ children · from Welcome (r-1)",
    "          ▾ p.intro (4)",
    "            ▾ Action · save (r-2)",
    "              · a.action (5)",
    "  ▾ section (6)",
    "    ▾ h2 (7)",
    "      · small (8)",
    // An instance that renders nothing and one that renders only text stand
    // at their recorded place, in region order.
    "    · Badge · new (r-3)",
    "    · Note · tip (r-4)",
    "    · p (9)",
    "    ▾ Card · main (r-5)",
    "      ▾ article.card (10)",
    // A slot that holds only text, with an instance inside it that renders
    // nothing.
    "        ▾ footer · from Welcome (r-6)",
    "          · Note · help (r-7)",
  ]);
  assert.deepEqual(allRows(treeOf(GALLERY)), [
    "▾ Card · main (r-0)",
    "  ▾ article.card (0)",
    "    ▾ Panel · outer (r-1)",
    "      ▾ div.panel (1)",
    "        ▾ children · from Card (r-2)",
    "          ▾ Badge · new (r-3)",
    "            · b.badge (2)",
    "    ▾ Frame · inner (r-4)",
    "      ▾ div.frame (3)",
    "        ▾ children · from Card (r-5)",
    "          ▾ Badge · new (r-6)",
    "            · b.badge (4)",
  ]);
});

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
    map: elementMap(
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
    "  ▾ div.toolbar (0)",
    "    ▾ children · from Welcome (r-1)",
    "      · p (1)",
    "      · components/spinner · busy (r-2)",
    "    · span (2)",
  ]);
});

test("the root range of a component's own page has no row, and its content stands where the root stands", () => {
  const pageRanges = ranges([root()], [inst("icon"), 0]);
  const page = {
    usage: readyUsage({
      instances: [instance("icon", "components/icon", "glyph")],
      ranges: pageRanges,
    }),
    map: elementMap(pageRanges, [
      ["div.wrapper", null, null],
      ["div.toolbar", 0, 0],
      ["svg.icon", 1, 1],
    ]),
  };
  assert.deepEqual(allRows(treeOf(page)), [
    "▾ div.wrapper (0)",
    "  ▾ div.toolbar (1)",
    "    ▾ Icon · glyph (r-1)",
    "      · svg.icon (2)",
  ]);
});

test("the default depth opens the element and slot rows that hold a component, also inside a component that the reader opens", () => {
  const tree = treeOf(WELCOME);
  assert.deepEqual(lines(layersRows(tree, DEFAULT_OPEN_ROWS, undefined)), [
    "▾ main.page (0)",
    "  ▾ header (1)",
    "    ▸ Toolbar · top (r-0)",
    "  ▾ section (6)",
    "    ▸ h2 (7)",
    "    · Badge · new (r-3)",
    "    · Note · tip (r-4)",
    "    · p (9)",
    "    ▸ Card · main (r-5)",
  ]);
  const toolbar = {
    ...DEFAULT_OPEN_ROWS,
    open: new Set(["instance:r-0:toolbar"]),
  };
  assert.deepEqual(lines(layersRows(tree, toolbar, undefined)).slice(2, 8), [
    "    ▾ Toolbar · top (r-0)",
    "      ▾ div.toolbar (2)",
    "        · span.label (3)",
    "        ▾ children · from Welcome (r-1)",
    "          ▾ p.intro (4)",
    "            ▸ Action · save (r-2)",
  ]);
});

test("a selection's path runs from the top of the tree to its own row: an element's row, the row of an instance's chosen copy, and none for a frame", () => {
  const welcome = treeOf(WELCOME);
  const element: CanvasSelected = { kind: "element", frame, element: 5 };
  assert.deepEqual(layersPath(welcome, element), [
    "element:0",
    "element:1",
    "instance:r-0:toolbar",
    "element:2",
    "slot:r-1:toolbar-children",
    "element:4",
    "instance:r-2:action",
    "element:5",
  ]);
  const gallery = treeOf(GALLERY);
  const later: CanvasSelected = {
    kind: "instance",
    frame,
    key: "badge",
    copy: "r-6",
  };
  const path = layersPath(gallery, later);
  assert.deepEqual(path, [
    "instance:r-0:card",
    "element:0",
    "instance:r-4:frame",
    "element:3",
    "slot:r-5:frame-children",
    "instance:r-6:badge",
  ]);
  const opened = { ...DEFAULT_OPEN_ROWS, open: new Set(path) };
  assert.deepEqual(lines(layersRows(gallery, opened, path.at(-1))).slice(-4), [
    "      ▾ div.frame (3)",
    "        ▾ children · from Card (r-5)",
    "          ▾ Badge · new (r-6) *",
    "            · b.badge (4)",
  ]);
  assert.deepEqual(layersPath(gallery, { kind: "frame", frame }), []);
  assert.deepEqual(layersPath(gallery, undefined), []);
});

test("the head counts instance records and their components, and its element-details line follows the frame's element state", () => {
  const model = (
    usage: Parameters<typeof layersModel>[0]["usage"],
    elements: FrameElementState = checked(WELCOME.map),
  ) => layersModel({ usage, elements, entryTitle: "Welcome", titles: TITLES });
  assert.deepEqual(model({ status: "pending" }), {
    head: { usage: { kind: "waiting" }, elementDetails: undefined },
    tree: undefined,
  });
  assert.deepEqual(model({ status: "unavailable" }).head, {
    usage: { kind: "unavailable" },
    elementDetails: undefined,
  });
  assert.equal(model({ status: "unavailable" }).tree, undefined);
  const empty = readyUsage({ instances: [], ranges: [] });
  const plain = elementMap([], [["main", null, null]]);
  assert.deepEqual(model(empty, checked(plain)).head, {
    usage: { kind: "empty" },
    elementDetails: undefined,
  });
  // Two Notes share a component; the Badge with two copies counts once.
  assert.deepEqual(model(WELCOME.usage).head.usage, {
    kind: "count",
    instances: 6,
    components: 5,
  });
  assert.deepEqual(model(GALLERY.usage, checked(GALLERY.map)).head.usage, {
    kind: "count",
    instances: 4,
    components: 4,
  });
  const lineOf = (elements: FrameElementState) =>
    model(WELCOME.usage, elements).head.elementDetails;
  assert.equal(lineOf({ kind: "idle" }), "loading");
  assert.equal(lineOf({ kind: "pending" }), "loading");
  assert.equal(lineOf({ kind: "unsupported" }), "unavailable");
  for (const reason of ["usage", "map", "check"] as const)
    assert.equal(
      lineOf({ kind: "unavailable", reason }),
      "unavailable",
      reason,
    );
  // A checked map of another usage waits for the read of this one.
  assert.equal(lineOf(checked(GALLERY.map)), "loading");
  assert.equal(model(WELCOME.usage, checked(GALLERY.map)).tree?.map, undefined);
});

test("without element details the tree lists its component rows alone, nested by holding component and each closed, and a press selects the first copy", () => {
  const pending = treeOf(GALLERY, { kind: "pending" });
  assert.deepEqual(lines(layersRows(pending, DEFAULT_OPEN_ROWS, undefined)), [
    "▸ Card · main (r-0)",
  ]);
  const rows = openRows(pending);
  assert.deepEqual(lines(rows), [
    "▾ Card · main (r-0)",
    "  ▾ Panel · outer (r-1)",
    "    · Badge · new (r-3)",
    "  ▾ Frame · inner (r-4)",
    "    · Badge · new (r-6)",
  ]);
  const select = (row: LayersRow | undefined) =>
    row?.layer.kind === "component" ? row.layer.select : undefined;
  assert.deepEqual(select(rows[4]), { key: "badge", copy: "r-3" });
  // With element details, the row of a later copy selects that copy.
  const later = openRows(treeOf(GALLERY)).find(
    (row) => row.id === "instance:r-6:badge",
  );
  assert.deepEqual(select(later), { key: "badge", copy: "r-6" });
});
