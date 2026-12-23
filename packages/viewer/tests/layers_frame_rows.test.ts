/**
 * The rows of the whole Layers tree: a row for each frame that the canvas
 * shows, and which frames stand open. The frames are those of the home
 * screen, and each holds the page of `WELCOME`.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import {
  framesRows,
  isFrameOpen,
  type FrameTreeRow,
} from "../src/shell/layers_frame_rows.js";
import { layersModel } from "../src/shell/layers_model.js";
import {
  DEFAULT_OPEN_FRAMES,
  followFrameSelection,
  setFrameRowOpen,
  setFramesOpen,
  type LayersOpenFrames,
  type SelectionPath,
} from "../src/shell/layers_open_rows.js";
import { layersPath } from "../src/shell/layers_rows.js";
import type { FramesLayers } from "../src/shell/use_frames_layers.js";

import { canvasPlans } from "./canvas_frame_fixture.js";
import { NO_EDITS } from "./layers_input_fixture.js";
import { listed, TITLES, treeOf, WELCOME } from "./layers_pages_fixture.js";

const frames = canvasPlans("product/browse/home").slice(0, 3);
const [first, second, third] = frames.map(({ key }) => key) as [
  string,
  string,
  string,
];

/** Each frame's layers, but the third's, whose usage waits. */
function layersOf(asked: string[] = []): FramesLayers {
  const usageOf = (key: string) =>
    key === third ? ({ status: "pending" } as const) : WELCOME.usage;
  return {
    holds: ({ key }) => key !== third,
    model: (frame) => {
      asked.push(frame!.key);
      return layersModel({
        usage: usageOf(frame!.key),
        elements: listed(WELCOME),
        entryTitle: "Welcome",
        titles: TITLES,
      });
    },
  };
}

/** The frames' own rows, each with its disclosure and its mark. */
const frameRows = (rows: readonly FrameTreeRow[]) =>
  rows
    .filter(({ row }) => !row)
    .map(({ disclosure, id, marked }) => [id, disclosure, marked]);

/** A selection of the Action on a frame, with its path in the tree. */
const action = (frame: string): SelectionPath => ({
  frame,
  path: layersPath(treeOf(WELCOME), {
    kind: "instance",
    frame,
    key: "action",
    copy: "r-2",
  }),
  whole: false,
});

test("each shown frame has a top row in the canvas's order, only the current frame stands open, and only its model is computed", () => {
  const asked: string[] = [];
  const rows = framesRows({
    current: first,
    edited: NO_EDITS,
    frames,
    layers: layersOf(asked),
    open: DEFAULT_OPEN_FRAMES,
    selection: undefined,
  });
  assert.deepEqual(frameRows(rows), [
    [first, "open", false],
    [second, "closed", false],
    // A frame that waits for its usage holds no rows.
    [third, "none", false],
  ]);
  assert.deepEqual(asked, [first]);
  const [, main] = rows;
  assert.deepEqual([main?.id, main?.depth], [`${first}/element:1`, 1]);
  const shown = rows.map(({ layer }) =>
    layer.kind === "frame" ? [layer.glyph, layer.name] : undefined,
  );
  assert.deepEqual(shown[0], ["desktop", "Desktop · Light"]);
  assert.deepEqual(shown.at(-2), ["mobile", "Mobile · Light"]);
});

test("two open frames hold the same layers under ids of their own, and a mark stands on the selection's frame only", () => {
  const selection = action(second);
  const open = followFrameSelection(
    setFramesOpen(DEFAULT_OPEN_FRAMES, [first], true),
    selection,
  );
  const rows = framesRows({
    current: second,
    edited: NO_EDITS,
    frames,
    layers: layersOf(),
    open,
    selection,
  });
  assert.equal(new Set(rows.map(({ id }) => id)).size, rows.length);
  assert.deepEqual(
    rows.filter(({ marked }) => marked).map(({ id }) => id),
    [`${second}/instance:r-2:action`],
  );
  const whole = { frame: second, path: [], whole: true };
  assert.deepEqual(
    frameRows(
      framesRows({
        current: second,
        edited: NO_EDITS,
        frames,
        layers: layersOf(),
        open,
        selection: whole,
      }),
    )[1],
    [second, "open", true],
  );
});

test("a selection opens its frame, also a closed one, and leaves the frames that the reader opened, but a frame open by default closes once another is current", () => {
  const shown = (state: LayersOpenFrames, current: string) =>
    [first, second].filter((key) => isFrameOpen(state, key, current));
  let state = followFrameSelection(DEFAULT_OPEN_FRAMES, action(second));
  assert.deepEqual(shown(state, second), [second]);
  state = setFramesOpen(state, [second], false);
  assert.deepEqual(shown(state, second), []);
  // The same selection opens nothing again, and a new one does.
  assert.equal(followFrameSelection(state, action(second)), state);
  state = followFrameSelection(state, {
    frame: second,
    path: [],
    whole: true,
  });
  assert.deepEqual(shown(state, second), [second]);
  state = setFramesOpen(state, [first], true);
  assert.deepEqual(shown(state, second), [first, second]);
  state = followFrameSelection(state, undefined);
  assert.deepEqual(shown(state, first), [first]);
});

test("a frame keeps the rows that the reader opened while the selection moves to another frame and back", () => {
  let state = setFrameRowOpen(
    DEFAULT_OPEN_FRAMES,
    first,
    "instance:r-5:card",
    true,
  );
  state = followFrameSelection(state, action(first));
  state = setFrameRowOpen(state, first, "instance:r-0:toolbar", false);
  state = followFrameSelection(state, action(second));
  const open = () => state.rows.get(first)!.open;
  assert.equal(open().has("instance:r-5:card"), true);
  assert.equal(open().has("instance:r-0:toolbar"), false);
  // The selection's return opens its path again.
  state = followFrameSelection(state, action(first));
  assert.equal(open().has("instance:r-5:card"), true);
  assert.equal(open().has("instance:r-0:toolbar"), true);
});
