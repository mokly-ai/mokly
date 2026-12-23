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
  elementLayers,
  inst,
  instance,
  ranges,
  readyUsage,
  root,
} from "./layers_fixture.js";
import {
  allRows,
  GALLERY,
  lines,
  listed,
  openRows,
  TITLES,
  treeOf,
  WELCOME,
} from "./layers_pages_fixture.js";

const frame = "desktop-light";

test("each row stands under the innermost row that holds it, with slot content below a slot row that names its writer", () => {
  assert.deepEqual(allRows(treeOf(WELCOME)), [
    "▾ main.page (1)",
    "  ▾ header (2)",
    "    ▾ Toolbar · top (r-0)",
    "      ▾ div.toolbar (3)",
    "        · span.label (4)",
    "        ▾ children · from Welcome (r-1)",
    "          ▾ p.intro (5)",
    "            ▾ Action · save (r-2)",
    "              · a.action (6)",
    "  ▾ section (7)",
    "    ▾ h2 (8)",
    "      · small (9)",
    // An instance that renders nothing and one that renders only text stand
    // at their recorded place, in region order.
    "    · Badge · new (r-3)",
    "    · Note · tip (r-4)",
    "    · p (10)",
    "    ▾ Card · main (r-5)",
    "      ▾ article.card (11)",
    // A slot that holds only text, with an instance inside it that renders
    // nothing.
    "        ▾ footer · from Welcome (r-6)",
    "          · Note · help (r-7)",
  ]);
  assert.deepEqual(allRows(treeOf(GALLERY)), [
    "▾ Card · main (r-0)",
    "  ▾ article.card (1)",
    "    ▾ Panel · outer (r-1)",
    "      ▾ div.panel (2)",
    "        ▾ children · from Card (r-2)",
    "          ▾ Badge · new (r-3)",
    "            · b.badge (3)",
    "    ▾ Frame · inner (r-4)",
    "      ▾ div.frame (4)",
    "        ▾ children · from Card (r-5)",
    "          ▾ Badge · new (r-6)",
    "            · b.badge (5)",
  ]);
});

test("the root range of a component's own page has no row, and its content stands where the root stands", () => {
  const pageRanges = ranges([root()], [inst("icon"), 0]);
  const page = {
    usage: readyUsage({
      instances: [instance("icon", "components/icon", "glyph")],
      ranges: pageRanges,
    }),
    list: elementLayers(pageRanges, [
      ["div.wrapper", null, null],
      ["div.toolbar", 0, 0],
      ["svg.icon", 1, 1],
    ]),
  };
  assert.deepEqual(allRows(treeOf(page)), [
    "▾ div.wrapper (1)",
    "  ▾ div.toolbar (2)",
    "    ▾ Icon · glyph (r-1)",
    "      · svg.icon (3)",
  ]);
});

test("the default depth opens the element and slot rows that hold a component, also inside a component that the reader opens", () => {
  const tree = treeOf(WELCOME);
  assert.deepEqual(lines(layersRows(tree, DEFAULT_OPEN_ROWS, undefined)), [
    "▾ main.page (1)",
    "  ▾ header (2)",
    "    ▸ Toolbar · top (r-0)",
    "  ▾ section (7)",
    "    ▸ h2 (8)",
    "    · Badge · new (r-3)",
    "    · Note · tip (r-4)",
    "    · p (10)",
    "    ▸ Card · main (r-5)",
  ]);
  const toolbar = {
    ...DEFAULT_OPEN_ROWS,
    open: new Set(["instance:r-0:toolbar"]),
  };
  assert.deepEqual(lines(layersRows(tree, toolbar, undefined)).slice(2, 8), [
    "    ▾ Toolbar · top (r-0)",
    "      ▾ div.toolbar (3)",
    "        · span.label (4)",
    "        ▾ children · from Welcome (r-1)",
    "          ▾ p.intro (5)",
    "            ▸ Action · save (r-2)",
  ]);
});

test("a selection's path runs from the top of the tree to its own row: an element's row, the row of an instance's chosen copy, and none for a frame", () => {
  const welcome = treeOf(WELCOME);
  const element: CanvasSelected = { kind: "element", frame, element: 6 };
  assert.deepEqual(layersPath(welcome, element), [
    "element:1",
    "element:2",
    "instance:r-0:toolbar",
    "element:3",
    "slot:r-1:toolbar-children",
    "element:5",
    "instance:r-2:action",
    "element:6",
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
    "element:1",
    "instance:r-4:frame",
    "element:4",
    "slot:r-5:frame-children",
    "instance:r-6:badge",
  ]);
  const opened = { ...DEFAULT_OPEN_ROWS, open: new Set(path) };
  assert.deepEqual(lines(layersRows(gallery, opened, path.at(-1))).slice(-4), [
    "      ▾ div.frame (4)",
    "        ▾ children · from Card (r-5)",
    "          ▾ Badge · new (r-6) *",
    "            · b.badge (5)",
  ]);
  // A chosen copy that the usage no longer gives the key marks the first copy.
  for (const copy of ["r-4", undefined])
    assert.equal(
      layersPath(gallery, { ...later, copy }).at(-1),
      "instance:r-3:badge",
      `copy ${copy}`,
    );
  // A tree with component rows alone has no row for an element.
  const components = treeOf(WELCOME, { kind: "pending" });
  const second: CanvasSelected = { kind: "element", frame, element: 3 };
  assert.deepEqual(layersPath(components, second), []);
  assert.deepEqual(layersPath(gallery, { kind: "frame", frame }), []);
  assert.deepEqual(layersPath(gallery, undefined), []);
});

test("the model counts instance records and their components, and the head's element-details line follows the frame's element state", () => {
  const model = (
    usage: Parameters<typeof layersModel>[0]["usage"],
    elements: FrameElementState = listed(WELCOME),
  ) => layersModel({ usage, elements, entryTitle: "Welcome", titles: TITLES });
  assert.deepEqual(model({ status: "pending" }), {
    head: { usage: "waiting", elementDetails: undefined },
    components: undefined,
    tree: undefined,
  });
  assert.deepEqual(model({ status: "unavailable" }).head, {
    usage: "unavailable",
    elementDetails: undefined,
  });
  assert.equal(model({ status: "unavailable" }).tree, undefined);
  const empty = readyUsage({ instances: [], ranges: [] });
  const plain = {
    usage: empty,
    list: elementLayers([], [["main", null, null]]),
  };
  assert.deepEqual(model(empty, listed(plain)).head, {
    usage: undefined,
    elementDetails: undefined,
  });
  assert.deepEqual(model(empty, listed(plain)).components, {
    instances: 0,
    components: 0,
  });
  // Two Notes share a component; the Badge with two copies counts once.
  assert.deepEqual(model(WELCOME.usage).components, {
    instances: 6,
    components: 5,
  });
  assert.deepEqual(model(GALLERY.usage, listed(GALLERY)).components, {
    instances: 4,
    components: 4,
  });
  const lineOf = (elements: FrameElementState) =>
    model(WELCOME.usage, elements).head.elementDetails;
  assert.equal(lineOf({ kind: "idle" }), "loading");
  assert.equal(lineOf({ kind: "pending" }), "loading");
  assert.equal(lineOf({ kind: "unsupported" }), "unavailable");
  for (const reason of ["usage", "list"] as const)
    assert.equal(
      lineOf({ kind: "unavailable", reason }),
      "unavailable",
      reason,
    );
  // Layers listed for a usage that names other regions wait for a list of
  // this one.
  assert.equal(lineOf(listed(GALLERY)), "loading");
  assert.equal(model(WELCOME.usage, listed(GALLERY)).tree?.layers, undefined);
  // Layers listed for another usage with the same regions stay listed, and
  // a usage that names another key at one region waits.
  assert.equal(model({ ...WELCOME.usage }).head.elementDetails, undefined);
  const renamed = {
    ...WELCOME.usage,
    ranges: WELCOME.usage.ranges.map((range, index) =>
      index === 3 ? { ...range, target: inst("other") } : range,
    ),
  };
  assert.equal(model(renamed).head.elementDetails, "loading");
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
