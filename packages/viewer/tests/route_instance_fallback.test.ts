import assert from "node:assert/strict";
import { test } from "node:test";

import {
  canvasSelectionReducer,
  NO_SELECTION,
  type CanvasFrameState,
  type CanvasSelectionAction,
} from "../src/shell/canvas_selection.js";

/** The frames' states: each shown, mounted, with the copies of its instances. */
function frames(
  usage: Readonly<Record<string, Record<string, readonly string[]>>>,
): ReadonlyMap<string, CanvasFrameState> {
  return new Map(
    Object.entries(usage).map(([key, value]) => [
      key,
      { generation: 1, shown: true, usage: new Map(Object.entries(value)) },
    ]),
  );
}

const reconcile = (
  states: ReadonlyMap<string, CanvasFrameState>,
): CanvasSelectionAction => ({ type: "reconcile", frames: states, set: false });

const after = (...actions: CanvasSelectionAction[]) =>
  actions.reduce(canvasSelectionReducer, NO_SELECTION);

test("a route's instance moves to the next frame whose ready usage holds it", () => {
  const routed: CanvasSelectionAction = {
    type: "route",
    instance: {
      frame: "mobile-dark",
      key: "toolbar",
      next: ["desktop-dark", "mobile-light"],
    },
  };
  const state = after(
    routed,
    reconcile(
      frames({
        "mobile-dark": {},
        "desktop-dark": { other: ["r-0"] },
        "mobile-light": { toolbar: ["r-3"] },
      }),
    ),
  );
  assert.deepEqual(state.selected, {
    kind: "instance",
    frame: "mobile-light",
    key: "toolbar",
    copy: "r-3",
  });
  assert.equal(state.pending, undefined);
  assert.equal(
    after(routed, reconcile(frames({ "mobile-dark": {}, "desktop-dark": {} })))
      .pending?.frame,
    "mobile-light",
    "a fallback frame whose usage is not ready yet keeps the instance waiting",
  );
});
