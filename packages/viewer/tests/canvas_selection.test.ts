import assert from "node:assert/strict";
import { test } from "node:test";

import { EVERY_FRAME, workspaceFrames } from "../src/shell/canvas_frames.js";
import {
  canvasSelectionReducer,
  NO_SELECTION,
  type CanvasFrameState,
  type CanvasSelectionAction,
  type CanvasSelectionState,
} from "../src/shell/canvas_selection.js";
import {
  routeSelection,
  schemeFrame,
} from "../src/shell/canvas_selection_frames.js";

import { workspace } from "./canvas_workspace_fixture.js";

/** The state after each action, from nothing selected. */
function after(...actions: CanvasSelectionAction[]): CanvasSelectionState {
  return actions.reduce(canvasSelectionReducer, NO_SELECTION);
}

/**
 * One frame's state: shown, mounted at `generation`, and the copies of each
 * instance of its ready usage.
 */
function frame(
  usage: Readonly<Record<string, readonly string[]>> | undefined,
  generation = 1,
  shown = true,
): ReadonlyMap<string, CanvasFrameState> {
  return new Map([
    [
      "mobile-light",
      { generation, shown, usage: usage && new Map(Object.entries(usage)) },
    ],
  ]);
}

const reconcile = (
  frames: ReadonlyMap<string, CanvasFrameState>,
  set = false,
): CanvasSelectionAction => ({ type: "reconcile", frames, set });

const toolbar = {
  type: "select",
  generation: 1,
  reveal: false,
  selected: {
    kind: "instance",
    frame: "mobile-light",
    key: "toolbar",
    copy: "r-0",
  },
} as const;

test("an instance selected without a reveal does not scroll Inspect when its usage leaves for one render and returns", () => {
  const state = after(
    toolbar,
    reconcile(frame(undefined)),
    reconcile(frame({ toolbar: ["r-0"] })),
  );
  assert.deepEqual(state.selected, toolbar.selected);
  assert.equal(state.reveal, 0);
});

test("a route's instance waits for its frame's ready usage, then selects its first copy and reveals once", () => {
  const routed: CanvasSelectionAction = {
    type: "route",
    instance: { frame: "mobile-light", key: "toolbar" },
  };
  const waiting = after(routed, reconcile(frame(undefined)));
  assert.equal(waiting.selected, undefined);
  const shown = after(
    routed,
    reconcile(frame(undefined)),
    reconcile(frame({ toolbar: ["r-0"] })),
    reconcile(frame(undefined)),
    reconcile(frame({ toolbar: ["r-0"] })),
  );
  assert.deepEqual(shown.selected, toolbar.selected);
  assert.equal(shown.reveal, 1);
  assert.deepEqual(
    after(routed, reconcile(frame({ toolbar: ["r-2", "r-5"] }))).selected,
    { kind: "instance", frame: "mobile-light", key: "toolbar", copy: "r-2" },
  );
  // A ready usage without the instance drops the route's instance.
  assert.equal(
    after(routed, reconcile(frame({ other: ["r-0"] }))).pending,
    undefined,
  );
});

test("a frame's replacement or an instance that leaves its ready usage clears it, and a set keeps the frame", () => {
  const usage = { toolbar: ["r-0"] };
  assert.equal(after(toolbar, reconcile(frame(usage, 2))).selected, undefined);
  assert.equal(
    after(toolbar, reconcile(frame({ other: ["r-0"] }))).selected,
    undefined,
  );
  assert.deepEqual(after(toolbar, reconcile(frame(usage, 2), true)).selected, {
    kind: "frame",
    frame: "mobile-light",
  });
  assert.deepEqual(
    after(toolbar, reconcile(frame({ other: ["r-0"] }), true)).selected,
    { kind: "frame", frame: "mobile-light" },
  );
  // A frame that the Frames filter hides takes its selection with it.
  assert.equal(
    after(toolbar, reconcile(frame(usage, 1, false))).selected,
    undefined,
  );
  assert.equal(after(toolbar, { type: "clear" }).selected, undefined);
});

test("a frame that follows the selection's scheme moves only from the frame that it followed", () => {
  const light = { kind: "frame", frame: "set/row:light" } as const;
  const chosen: CanvasSelectionAction = {
    type: "select",
    generation: undefined,
    selected: light,
    reveal: false,
  };
  const follow: CanvasSelectionAction = {
    type: "follow",
    from: "set/row:light",
    frame: "set/row:dark",
  };
  assert.deepEqual(after(chosen, follow).selected, {
    kind: "frame",
    frame: "set/row:dark",
  });
  // A route that selects another frame in the same render wins.
  const routed: CanvasSelectionAction = {
    type: "route",
    frame: "set/other:dark",
  };
  assert.deepEqual(after(chosen, routed, follow).selected, {
    kind: "frame",
    frame: "set/other:dark",
  });
});

test("a linked instance selects on the route's frame, else on the reader's view, then on the other shown frames", () => {
  const light = workspace("product/browse/home", false);
  const plans = workspaceFrames(light, EVERY_FRAME);
  const routed = {
    compact: false,
    path: light.entry.path,
    preview: "light",
    savedVariant: false,
    scheme: "light",
  } as const;
  assert.deepEqual(
    routeSelection(
      {
        view: { kind: "home" },
        colorScheme: "dark",
        instance: "k",
        viewport: "desktop",
      },
      plans,
      routed,
    ),
    // The screen has no dark view, so its Light frame takes the instance.
    { instance: { frame: "desktop-light", key: "k", next: ["mobile-light"] } },
  );
  assert.equal(
    routeSelection({ view: { kind: "home" } }, plans, routed),
    undefined,
  );
  // A link that names no view selects on the reader's preview scheme, then
  // on the other frames of that scheme, then on the other scheme's.
  const dark = workspace("product/browse/home", true);
  const both = workspaceFrames(dark, EVERY_FRAME);
  assert.deepEqual(
    routeSelection({ view: { kind: "home" }, instance: "k" }, both, {
      ...routed,
      preview: "dark",
    }),
    {
      instance: {
        frame: "mobile-dark",
        key: "k",
        next: ["desktop-dark", "desktop-light", "mobile-light"],
      },
    },
  );
  // A hidden frame cannot hold the selection, so it is never a fallback.
  const hidden = both.map((plan) =>
    plan.scheme === "light" ? { ...plan, hidden: true } : plan,
  );
  assert.deepEqual(
    routeSelection({ view: { kind: "home" }, instance: "k" }, hidden, {
      ...routed,
      preview: "dark",
    }),
    { instance: { frame: "mobile-dark", key: "k", next: ["desktop-dark"] } },
  );
  // The compact layout shows the frame of the preview scheme alone, so the
  // link's instance selects there.
  const compact = routeSelection(
    { view: { kind: "home" }, colorScheme: "light", instance: "k" },
    both,
    { ...routed, compact: true, preview: "dark", scheme: "dark" },
  );
  assert.ok(compact && "instance" in compact);
  assert.equal(compact.instance.frame, "mobile-dark");
});

test("a routed saved variant selects its frame in the scheme that the layout names", () => {
  const variant = workspace("components/action/default", true);
  const plans = workspaceFrames(variant, EVERY_FRAME);
  const route = { view: { kind: "home" } } as const;
  const path = "components/action/default";
  assert.deepEqual(
    routeSelection(route, plans, {
      compact: false,
      path,
      preview: "light",
      savedVariant: true,
      scheme: "light",
    }),
    { frame: "components/action/default:light" },
  );
  assert.deepEqual(
    routeSelection(route, plans, {
      compact: true,
      path,
      preview: "light",
      savedVariant: true,
      scheme: "dark",
    }),
    { frame: "components/action/default:dark" },
  );
  // The set's own route selects no frame.
  assert.equal(
    routeSelection(route, plans, {
      compact: false,
      path: "components/action",
      preview: "light",
      savedVariant: false,
      scheme: "light",
    }),
    undefined,
  );
});

test("in the compact layout a set's selected frame moves to its row's frame of the selection's scheme", () => {
  const plans = workspaceFrames(
    workspace("components/action/default", true),
    EVERY_FRAME,
  );
  const light = "components/action/default:light";
  assert.equal(
    schemeFrame(plans, light, "dark"),
    "components/action/default:dark",
  );
  assert.equal(schemeFrame(plans, light, "light"), undefined);
  assert.equal(schemeFrame(plans, undefined, "dark"), undefined);
  // A row without a dark frame keeps its Light frame.
  const lightOnly = workspaceFrames(
    workspace("components/action/default", false),
    EVERY_FRAME,
  );
  assert.equal(schemeFrame(lightOnly, light, "dark"), undefined);
});
