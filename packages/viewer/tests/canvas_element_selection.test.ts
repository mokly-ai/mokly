import assert from "node:assert/strict";
import { test } from "node:test";

import type { ComponentRangeRecord, ElementMapV1 } from "@mokly/model";

import { canvasClickSelection } from "../src/shell/canvas_click_selection.js";
import {
  canvasSelectionReducer,
  NO_SELECTION,
  type CanvasFrameState,
  type CanvasSelected,
} from "../src/shell/canvas_selection.js";

const frame = "desktop-light";
const ranges: readonly ComponentRangeRecord[] = [
  { id: "r-0", target: { kind: "instance", instanceKey: "toolbar" } },
  {
    id: "r-1",
    parentId: "r-0",
    target: { kind: "slot", slotKey: "content" },
  },
  {
    id: "r-2",
    parentId: "r-0",
    target: { kind: "instance", instanceKey: "action" },
  },
];
const map: ElementMapV1 = {
  schemaVersion: 1,
  count: 4,
  tagChecksum: 0,
  strings: ["main", "span", "div", "button"],
  regions: [
    ["instance", "toolbar", null],
    ["slot", "content", null],
    ["instance", "action", null],
  ],
  rows: [
    [0, 0, null, null, null, null, null, 0],
    [1, 0, 0, 0, null, null, null, 0],
    [2, 0, 1, 1, null, null, null, 0],
    [3, 0, 1, 2, null, null, null, 0],
  ],
};
const toolbar = { kind: "instance", frame, key: "toolbar" } as const;
const toolbarElement = { kind: "element", frame, element: 1 } as const;

test("a ready click can select an entry element or an element held by the previously selected component", () => {
  assert.deepEqual(
    canvasClickSelection({
      frame,
      selected: undefined,
      key: null,
      element: 0,
      map,
      ranges,
    }),
    { kind: "element", frame, element: 0 },
  );
  assert.deepEqual(
    canvasClickSelection({
      frame,
      selected: undefined,
      key: "toolbar",
      element: 1,
      map: undefined,
      ranges,
    }),
    toolbar,
  );
  assert.deepEqual(
    canvasClickSelection({
      frame,
      selected: toolbar,
      key: "toolbar",
      element: 2,
      map,
      ranges,
    }),
    { kind: "element", frame, element: 2 },
  );
});

test("clicking a component's text in its parent keeps the selection, and a nested component can take the click", () => {
  for (const selected of [toolbar, toolbarElement]) {
    const click = { frame, selected, map, ranges };
    assert.equal(
      canvasClickSelection({ ...click, key: "toolbar", element: 0 }),
      undefined,
      selected.kind,
    );
    assert.deepEqual(
      canvasClickSelection({ ...click, key: "action", element: 3 }),
      { kind: "instance", frame, key: "action" },
      selected.kind,
    );
  }
  assert.deepEqual(
    canvasClickSelection({
      frame,
      selected: { kind: "element", frame, element: 2 },
      key: "toolbar",
      element: 1,
      map,
      ranges,
    }),
    toolbarElement,
  );
});

test("clicks that would select an element keep the selection until a checked map can name it", () => {
  for (const key of [null, "toolbar"]) {
    const click = { frame, selected: toolbar, key, ranges };
    assert.equal(
      canvasClickSelection({ ...click, element: 1, map: undefined }),
      undefined,
    );
    assert.equal(
      canvasClickSelection({ ...click, element: 4, map }),
      undefined,
    );
    assert.equal(
      canvasClickSelection({ ...click, element: undefined, map }),
      undefined,
    );
  }
});

test("an element selection clears on replacement, lost usage, a missing map, or a failed check", () => {
  const ready: CanvasFrameState = {
    generation: 1,
    shown: true,
    usage: new Set(["toolbar"]),
    elementCount: 4,
  };
  const select = (selected: CanvasSelected) =>
    canvasSelectionReducer(NO_SELECTION, {
      type: "select",
      selected,
      generation: 1,
      reveal: true,
    });
  const reconcile = (
    state: CanvasFrameState,
    selected: CanvasSelected,
    set = false,
  ) =>
    canvasSelectionReducer(select(selected), {
      type: "reconcile",
      frames: new Map([[frame, state]]),
      set,
    });
  assert.deepEqual(reconcile(ready, toolbarElement), select(toolbarElement));
  for (const state of [
    { ...ready, generation: 2 },
    { ...ready, usage: undefined },
    { ...ready, elementCount: undefined },
  ]) {
    const cleared = reconcile(state, toolbarElement);
    assert.equal(cleared.selected, undefined);
    assert.equal(cleared.reveal, 1);
    assert.deepEqual(reconcile(state, toolbarElement, true).selected, {
      kind: "frame",
      frame,
    });
  }
  assert.deepEqual(
    reconcile({ ...ready, elementCount: undefined }, toolbar).selected,
    toolbar,
  );
});
