import assert from "node:assert/strict";
import { test } from "node:test";

import type { ComponentRangeRecord, ElementMapV1 } from "@mokly/model";

import { canvasClickSelection } from "../src/shell/canvas_click_selection.js";
import { EVERY_FRAME, workspaceFrames } from "../src/shell/canvas_frames.js";
import {
  canvasSelectionReducer,
  NO_SELECTION,
  type CanvasFrameState,
  type CanvasSelected,
  type CanvasSelectionState,
} from "../src/shell/canvas_selection.js";
import {
  canvasFrameStates,
  frameStatesSignature,
} from "../src/shell/canvas_selection_frames.js";
import type { FrameElementState } from "../src/shell/frame_element_session.js";

import { workspace } from "./canvas_workspace_fixture.js";
import { addFrame, elementRegistry } from "./frame_elements_fixture.js";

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
const toolbar = {
  kind: "instance",
  frame,
  key: "toolbar",
  copy: "r-0",
} as const;
const toolbarElement = { kind: "element", frame, element: 1 } as const;
/** A click on the frame in Inspect, while no inspection claims the frames. */
const inspect = { frame, mode: "inspect", claim: undefined } as const;

test("a ready click can select an entry element or an element held by the previously selected component", () => {
  assert.deepEqual(
    canvasClickSelection({
      ...inspect,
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
      ...inspect,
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
      ...inspect,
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
    const click = { ...inspect, selected, map, ranges };
    assert.equal(
      canvasClickSelection({ ...click, key: "toolbar", element: 0 }),
      undefined,
      selected.kind,
    );
    assert.deepEqual(
      canvasClickSelection({ ...click, key: "action", element: 3 }),
      { kind: "instance", frame, key: "action", copy: "r-2" },
      selected.kind,
    );
  }
  assert.deepEqual(
    canvasClickSelection({
      ...inspect,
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
    const click = { ...inspect, selected: toolbar, key, ranges };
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
    usage: new Map([["toolbar", ["r-0"]]]),
    elements: { kind: "ready", count: 4 },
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
  const invalid: CanvasFrameState[] = [
    { ...ready, generation: 2 },
    { ...ready, usage: undefined },
    { ...ready, elements: { kind: "unavailable" } },
    { ...ready, elements: { kind: "unsupported" } },
    { ...ready, elements: { kind: "ready", count: 1 } },
  ];
  for (const state of invalid) {
    const cleared = reconcile(state, toolbarElement);
    assert.equal(cleared.selected, undefined);
    assert.equal(cleared.reveal, 1);
    assert.deepEqual(reconcile(state, toolbarElement, true).selected, {
      kind: "frame",
      frame,
    });
  }
  assert.deepEqual(
    reconcile({ ...ready, elements: { kind: "unavailable" } }, toolbar)
      .selected,
    toolbar,
  );
});

test("a usage update keeps the element while its check waits and clears it only if the check fails", async () => {
  const data = workspace("product/browse/home", false);
  const plans = workspaceFrames(data, EVERY_FRAME);
  const { registry } = elementRegistry();
  const { session } = addFrame(registry);
  const sessions = new Map([[frame, session]]);
  const ready = await registry.elements.prepare(session);
  assert.equal(ready.kind, "ready");
  const states = (state: FrameElementState) =>
    canvasFrameStates(plans, sessions, { frame, state });
  const reconcile = (
    selection: CanvasSelectionState,
    state: FrameElementState,
  ) =>
    canvasSelectionReducer(selection, {
      type: "reconcile",
      frames: states(state),
      set: false,
    });
  const selected = canvasSelectionReducer(NO_SELECTION, {
    type: "select",
    generation: session.generation,
    selected: { kind: "element", frame, element: 0 },
    reveal: true,
  });
  const idle = reconcile(selected, { kind: "idle" });
  const waiting = reconcile(idle, { kind: "pending" });
  const failed = { kind: "unavailable", reason: "check" } as const;

  assert.deepEqual(idle, selected);
  assert.deepEqual(waiting, selected);
  assert.deepEqual(reconcile(waiting, ready), selected);
  assert.equal(reconcile(waiting, failed).selected, undefined);
  assert.notEqual(
    frameStatesSignature(states({ kind: "pending" })),
    frameStatesSignature(states(failed)),
  );
});

test("removing the selected session clears its element and a set keeps the frame selected", async () => {
  const data = workspace("product/browse/home", false);
  const plans = workspaceFrames(data, EVERY_FRAME);
  const { registry } = elementRegistry();
  const first = addFrame(registry).session;
  const selected = canvasSelectionReducer(NO_SELECTION, {
    type: "select",
    generation: first.generation,
    selected: { kind: "element", frame, element: 0 },
    reveal: true,
  });
  assert.equal((await registry.elements.prepare(first)).kind, "ready");
  registry.elements.remove(first);
  const sessions = new Map([[frame, first] as const]);
  const states = canvasFrameStates(plans, sessions, {
    frame,
    state: registry.elements.getState(first),
  });
  const cleared = canvasSelectionReducer(selected, {
    type: "reconcile",
    frames: states,
    set: false,
  });
  const kept = canvasSelectionReducer(selected, {
    type: "reconcile",
    frames: states,
    set: true,
  });
  assert.equal(cleared.selected, undefined);
  assert.deepEqual(kept.selected, { kind: "frame", frame });
});
