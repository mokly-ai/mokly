import assert from "node:assert/strict";
import { test } from "node:test";

import { EVERY_FRAME, workspaceFrames } from "../src/shell/canvas_frames.js";
import {
  canvasSelectionReducer,
  NO_SELECTION,
  type CanvasFrameState,
  type CanvasSelectionAction,
} from "../src/shell/canvas_selection.js";
import {
  canvasFrameStates,
  frameStatesSignature,
} from "../src/shell/canvas_selection_frames.js";

import { workspace } from "./canvas_workspace_fixture.js";
import { addFrame, elementRegistry } from "./frame_elements_fixture.js";
import {
  inst,
  instance,
  ranges,
  readyUsage,
  slotOf,
} from "./layers_fixture.js";

/** The state after each action, from nothing selected. */
const after = (...actions: CanvasSelectionAction[]) =>
  actions.reduce(canvasSelectionReducer, NO_SELECTION);

/** One shown frame's state, with the copies of each instance of its usage. */
function frame(
  usage: Readonly<Record<string, readonly string[]>> | undefined,
): ReadonlyMap<string, CanvasFrameState> {
  return new Map([
    [
      "mobile-light",
      {
        generation: 1,
        shown: true,
        usage: usage && new Map(Object.entries(usage)),
      },
    ],
  ]);
}

const reconcile = (
  frames: ReadonlyMap<string, CanvasFrameState>,
): CanvasSelectionAction => ({ type: "reconcile", frames, set: false });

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

test("an instance keeps its chosen copy through a reconcile, and takes the first copy when its copy leaves the key", () => {
  const later: CanvasSelectionAction = {
    ...toolbar,
    selected: { ...toolbar.selected, copy: "r-5" },
  };
  const copies = frame({ toolbar: ["r-2", "r-5"] });
  const kept = after(later, reconcile(copies), reconcile(frame(undefined)));
  assert.deepEqual(kept.selected, { ...toolbar.selected, copy: "r-5" });
  // A new document can give the copy's range to another region.
  const moved = after(later, reconcile(frame({ toolbar: ["r-2", "r-6"] })));
  assert.deepEqual(moved.selected, { ...toolbar.selected, copy: "r-2" });
  assert.equal(moved.reveal, 0);
  // An instance selected before its usage was ready names its first copy.
  const unnamed: CanvasSelectionAction = {
    ...toolbar,
    selected: { ...toolbar.selected, copy: undefined },
  };
  assert.deepEqual(after(unnamed, reconcile(copies)).selected, {
    ...toolbar.selected,
    copy: "r-2",
  });
});

test("the frame states give the copies of each instance of a ready usage, and their signature changes with the copies", () => {
  const plans = workspaceFrames(
    workspace("product/browse/home", false),
    EVERY_FRAME,
  );
  const [badge, card, children] = ["b", "c", "d"].map((digit) =>
    digit.repeat(64),
  ) as [string, string, string];
  const instances = [
    instance(badge, "components/badge", "new"),
    instance(card, "components/card", "main"),
  ];
  const twice = ranges(
    [inst(card)],
    [slotOf(children), 0],
    [inst(badge), 1],
    [inst(badge), 1],
  );
  const { registry } = elementRegistry();
  const { session } = addFrame(registry, {
    usage: readyUsage({ instances, ranges: twice }),
  });
  const states = () =>
    canvasFrameStates(plans, new Map([["desktop-light", session]]), undefined);
  const before = states();
  assert.deepEqual(
    before.get("desktop-light")?.usage,
    new Map([
      [badge, ["r-2", "r-3"]],
      [card, ["r-0"]],
    ]),
  );
  session.usage = readyUsage({ instances, ranges: twice.slice(0, 3) });
  assert.notEqual(frameStatesSignature(states()), frameStatesSignature(before));
});
