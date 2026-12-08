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
import { shownCopy } from "../src/shell/canvas_shown_copy.js";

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

const routed: CanvasSelectionAction = {
  type: "route",
  instance: { frame: "mobile-light", key: "toolbar" },
};

test("a route's instance with copies asks for a boundary list, whose copy applies only to the selection that asked for it", () => {
  const route = after(routed, reconcile(frame({ toolbar: ["r-2", "r-5"] })));
  const request = route.listRequest;
  assert.ok(request);
  assert.equal(request.selected, route.selected);
  const listed = canvasSelectionReducer(route, {
    type: "listed",
    request,
    copy: "r-5",
  });
  assert.deepEqual(listed.selected, { ...toolbar.selected, copy: "r-5" });
  assert.equal(listed.listRequest, undefined);
  // A selection made before the list comes keeps its own copy.
  const clicked = canvasSelectionReducer(route, toolbar);
  assert.deepEqual(
    canvasSelectionReducer(clicked, { type: "listed", request, copy: "r-5" }),
    clicked,
  );
  // So does a copy that a new usage moved before the list comes.
  const moved = canvasSelectionReducer(
    route,
    reconcile(frame({ toolbar: ["r-3", "r-5"] })),
  );
  assert.deepEqual(
    canvasSelectionReducer(moved, { type: "listed", request, copy: "r-5" })
      .selected,
    { ...toolbar.selected, copy: "r-3" },
  );
  // A key with one copy asks for no list.
  const single = after(routed, reconcile(frame({ toolbar: ["r-0"] })));
  assert.equal(single.listRequest, undefined);
});

test("the host's scroll asks for a boundary list only for the selected instance on its frame", () => {
  const selected = after(toolbar);
  const scrolled = canvasSelectionReducer(selected, {
    type: "scrolled",
    frame: "mobile-light",
    key: "toolbar",
  });
  assert.equal(scrolled.listRequest?.selected, selected.selected);
  // The list of the newest scroll decides.
  const older = scrolled.listRequest!;
  const again = canvasSelectionReducer(scrolled, {
    type: "scrolled",
    frame: "mobile-light",
    key: "toolbar",
  });
  const newer = again.listRequest!;
  const late = [
    { request: older, copy: "r-5" },
    { request: newer, copy: "r-2" },
  ].reduce(
    (state, { request, copy }) =>
      canvasSelectionReducer(state, { type: "listed", request, copy }),
    again,
  );
  assert.deepEqual(late.selected, { ...toolbar.selected, copy: "r-2" });
  for (const [frame, key] of [
    ["mobile-light", "other"],
    ["desktop-light", "toolbar"],
  ] as const)
    assert.equal(
      canvasSelectionReducer(selected, { type: "scrolled", frame, key }),
      selected,
      `${frame} ${key}`,
    );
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

test("a boundary list shows the first copy of the key with a box, and a listed range of another region is no copy", () => {
  const pageRanges = ranges(
    [inst("card")],
    [slotOf("children"), 0],
    [inst("badge"), 1],
    [slotOf("children"), 0],
    [inst("badge"), 3],
  );
  const box = { x: 0, y: 0, width: 4, height: 4 };
  const listed = [
    {
      key: "badge",
      ranges: [
        { id: "r-1", boxes: [box] },
        { id: "r-2", boxes: [] },
        { id: "r-4", boxes: [box] },
      ],
    },
  ];
  assert.equal(shownCopy(listed, pageRanges, "badge"), "r-4");
  assert.equal(shownCopy([], pageRanges, "badge"), "r-2");
});
