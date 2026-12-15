import assert from "node:assert/strict";
import { test } from "node:test";

import {
  canvasSelectionReducer,
  NO_SELECTION,
  type CanvasFrameState,
  type CanvasSelectionAction,
} from "../src/shell/canvas_selection.js";

/**
 * The frames' states: each mounted, with the copies of its instances, and
 * shown unless `hidden` names it.
 */
function frames(
  usage: Readonly<Record<string, Record<string, readonly string[]>>>,
  hidden: readonly string[] = [],
): ReadonlyMap<string, CanvasFrameState> {
  return new Map(
    Object.entries(usage).map(([key, value]) => [
      key,
      {
        generation: 1,
        shown: !hidden.includes(key),
        usage: new Map(Object.entries(value)),
      },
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

test("a shown frame that the reader hides while the instance waits hands it on", () => {
  const state = after(
    {
      type: "route",
      instance: {
        frame: "mobile-light",
        key: "toolbar",
        next: ["mobile-dark"],
      },
    },
    reconcile(
      frames(
        {
          "mobile-light": { toolbar: ["r-0"] },
          "mobile-dark": { toolbar: ["r-1"] },
        },
        ["mobile-light"],
      ),
    ),
  );
  assert.equal(state.selected?.frame, "mobile-dark");
});

test("an instance that only a hidden frame holds waits for that frame to show, then selects there", () => {
  const routed: CanvasSelectionAction = {
    type: "route",
    instance: {
      frame: "mobile-dark",
      key: "card",
      next: [],
      hidden: ["desktop-dark"],
    },
  };
  const usage = { "mobile-dark": {}, "desktop-dark": { card: ["r-2"] } };
  const found = after(routed, reconcile(frames(usage, ["desktop-dark"])));
  assert.equal(found.selected, undefined);
  assert.deepEqual(found.pending, {
    frame: "desktop-dark",
    key: "card",
    hidden: [],
    fallback: true,
    found: true,
  });
  const shown = after(
    routed,
    reconcile(frames(usage, ["desktop-dark"])),
    reconcile(frames(usage)),
  );
  assert.deepEqual(shown.selected, {
    kind: "instance",
    frame: "desktop-dark",
    key: "card",
    copy: "r-2",
  });
  // No frame holds it: the instance is dropped.
  assert.equal(
    after(
      routed,
      reconcile(
        frames({ "mobile-dark": {}, "desktop-dark": {} }, ["desktop-dark"]),
      ),
    ).pending,
    undefined,
  );
});
