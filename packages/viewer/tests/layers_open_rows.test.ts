import assert from "node:assert/strict";
import { test } from "node:test";

import type { CanvasSelected } from "../src/shell/canvas_selection.js";
import {
  DEFAULT_OPEN_ROWS,
  followSelection,
  setRowOpen,
} from "../src/shell/layers_open_rows.js";
import { layersPath, layersRows } from "../src/shell/layers_rows.js";

import { GALLERY, lines, treeOf, WELCOME } from "./layers_pages_fixture.js";

const frame = "desktop-light";
const action: CanvasSelected = {
  kind: "instance",
  frame,
  key: "action",
  copy: "r-2",
};
const DEFAULT_ROWS = [
  "▾ main.page (1)",
  "  ▾ header (2)",
  "    ▸ Toolbar · top (r-0)",
  "  ▾ section (7)",
  "    ▸ h2 (8)",
  "    · Badge · new (r-3)",
  "    · Note · tip (r-4)",
  "    · p (10)",
  "    ▸ Card · main (r-5)",
];

test("when the first list settles with layers, the element rows join: each row that the reader opened stays open, and the selection's path opens", () => {
  const pending = treeOf(WELCOME, { kind: "pending" });
  // The reader opens the Card while the element details load.
  let state = followSelection(DEFAULT_OPEN_ROWS, frame, []);
  state = setRowOpen(state, "instance:r-5:card", true);
  state = followSelection(state, frame, layersPath(pending, action));
  assert.deepEqual(lines(layersRows(pending, state, state.path.at(-1))), [
    "▾ Toolbar · top (r-0)",
    "  · Action · save (r-2) *",
    "· Badge · new (r-3)",
    "· Note · tip (r-4)",
    "▾ Card · main (r-5)",
    "  · Note · help (r-7)",
  ]);
  const joined = treeOf(WELCOME);
  state = followSelection(state, frame, layersPath(joined, action));
  assert.deepEqual(lines(layersRows(joined, state, state.path.at(-1))), [
    "▾ main.page (1)",
    "  ▾ header (2)",
    "    ▾ Toolbar · top (r-0)",
    "      ▾ div.toolbar (3)",
    "        · span.label (4)",
    "        ▾ children · from Welcome (r-1)",
    "          ▾ p.intro (5)",
    "            ▾ Action · save (r-2) *",
    "              · a.action (6)",
    "  ▾ section (7)",
    "    ▸ h2 (8)",
    "    · Badge · new (r-3)",
    "    · Note · tip (r-4)",
    "    · p (10)",
    "    ▾ Card · main (r-5)",
    "      ▾ article.card (11)",
    "        ▾ footer · from Welcome (r-6)",
    "          · Note · help (r-7)",
  ]);
});

test("a failed list takes the element rows away and a later list brings them back: the reader's rows stay, and the path opens again", () => {
  const joined = treeOf(WELCOME);
  const failed = treeOf(WELCOME, { kind: "unavailable", reason: "list" });
  let state = followSelection(
    DEFAULT_OPEN_ROWS,
    frame,
    layersPath(joined, action),
  );
  state = setRowOpen(state, "instance:r-5:card", true);
  state = setRowOpen(state, "element:3", false);
  state = followSelection(state, frame, layersPath(failed, action));
  assert.deepEqual(lines(layersRows(failed, state, state.path.at(-1))), [
    "▾ Toolbar · top (r-0)",
    "  · Action · save (r-2) *",
    "· Badge · new (r-3)",
    "· Note · tip (r-4)",
    "▾ Card · main (r-5)",
    "  · Note · help (r-7)",
  ]);
  state = followSelection(state, frame, layersPath(joined, action));
  const rows = lines(layersRows(joined, state, state.path.at(-1)));
  assert.deepEqual(rows.slice(2, 9), [
    "    ▾ Toolbar · top (r-0)",
    "      ▾ div.toolbar (3)",
    "        · span.label (4)",
    "        ▾ children · from Welcome (r-1)",
    "          ▾ p.intro (5)",
    "            ▾ Action · save (r-2) *",
    "              · a.action (6)",
  ]);
  assert.equal(rows[14], "    ▾ Card · main (r-5)");
});

test("another frame opens at the default depth, and a cleared selection keeps each row as it stands", () => {
  const tree = treeOf(WELCOME);
  const selected = followSelection(
    DEFAULT_OPEN_ROWS,
    frame,
    layersPath(tree, action),
  );
  const cleared = followSelection(selected, frame, []);
  assert.deepEqual(lines(layersRows(tree, cleared, undefined)).slice(2, 9), [
    "    ▾ Toolbar · top (r-0)",
    "      ▾ div.toolbar (3)",
    "        · span.label (4)",
    "        ▾ children · from Welcome (r-1)",
    "          ▾ p.intro (5)",
    "            ▾ Action · save (r-2)",
    "              · a.action (6)",
  ]);
  const other = followSelection(cleared, "mobile-light", []);
  assert.deepEqual(lines(layersRows(tree, other, undefined)), DEFAULT_ROWS);
  // A row id that names no row of another document's tree is ignored.
  assert.deepEqual(lines(layersRows(treeOf(GALLERY), cleared, undefined)), [
    "▸ Card · main (r-0)",
  ]);
});

test("the reader opens and closes any row, also a row that the default depth or the selection's path opened", () => {
  const tree = treeOf(WELCOME);
  let state = followSelection(
    DEFAULT_OPEN_ROWS,
    frame,
    layersPath(tree, action),
  );
  state = setRowOpen(state, "instance:r-0:toolbar", false);
  state = setRowOpen(state, "element:7", false);
  state = setRowOpen(state, "element:8", false);
  state = setRowOpen(state, "element:8", true);
  // The same path opens nothing again.
  state = followSelection(state, frame, layersPath(tree, action));
  assert.deepEqual(lines(layersRows(tree, state, undefined)), [
    "▾ main.page (1)",
    "  ▾ header (2)",
    "    ▸ Toolbar · top (r-0)",
    "  ▸ section (7)",
  ]);
  state = setRowOpen(state, "element:7", true);
  assert.deepEqual(lines(layersRows(tree, state, undefined)).slice(3, 6), [
    "  ▾ section (7)",
    "    ▾ h2 (8)",
    "      · small (9)",
  ]);
});
