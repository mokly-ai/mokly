import assert from "node:assert/strict";
import { test } from "node:test";

import type { FrameRef, RemoteCursor } from "../src/host/presence.js";
import {
  frameAreas,
  type Point,
  type StageLayout,
} from "../src/shell/canvas_stage_geometry.js";
import type { ParticipatingArea } from "../src/shell/canvas_stage_pointer.js";
import { remoteCursorPlaces } from "../src/shell/remote_cursor_places.js";

import { addFrame, elementRegistry } from "./frame_elements_fixture.js";

const frame = (
  screenPath: string,
  colorScheme: FrameRef["colorScheme"],
): FrameRef => ({ screenPath, viewport: "desktop", colorScheme });
const SMALL_LIGHT = frame("card/small", "light");
const SMALL_DARK = frame("card/small", "dark");
const WIDE_LIGHT = frame("card/wide", "light");
const LAST_LIGHT = frame("card/last", "light");

/**
 * A variant set whose lower rows have no Dark frame. Small · Light covers x 0
 * to 60 and y 0 to 40, and Small · Dark x 340 to 400 and y 0 to 40. Wide ·
 * Light, x 0 to 300 and y 104 to 204, and Last · Light, x 0 to 300 and y 268
 * to 368, stand diagonally from Small · Dark. The section's origin is the
 * stage's, at zoom 1.
 */
const layout: StageLayout = {
  extent: {
    columns: [
      { fixed: 0 },
      { scaled: 300 },
      { fixed: 40 },
      { scaled: 60 },
      { fixed: 0 },
    ],
    rows: [
      { fixed: 0 },
      { scaled: 40 },
      { fixed: 64 },
      { scaled: 100 },
      { fixed: 64 },
      { scaled: 100 },
      { fixed: 0 },
    ],
  },
  frames: [
    { frame: SMALL_LIGHT, column: 0, row: 0, width: 60, height: 40 },
    { frame: SMALL_DARK, column: 1, row: 0, width: 60, height: 40 },
    { frame: WIDE_LIGHT, column: 0, row: 1, width: 300, height: 100 },
    { frame: LAST_LIGHT, column: 0, row: 2, width: 300, height: 100 },
  ],
  room: { left: 0, top: 0, width: 800, height: 600 },
  view: { placedBy: "reader", x: 0, y: 0, zoom: 1 },
};

/**
 * Where the tip of a pointer stands that a reader holds `dx` and `dy` beside
 * Small · Dark, from its bottom left corner at (340, 40) unless `x` and `y`
 * name another point of its document. This reader scrolled each document by
 * `scrollX`.
 */
function tip(
  { dx, dy, x = 0, y = 40 }: Record<"dx" | "dy", number> & Partial<Point>,
  {
    idle,
    scrollX = 0,
    stage = layout,
  }: { idle?: FrameRef; scrollX?: number; stage?: StageLayout } = {},
) {
  const { session } = addFrame(elementRegistry().registry);
  const participating: ParticipatingArea[] = frameAreas(stage, 1)
    .filter((area) => area.frame !== idle)
    .map((area) => ({
      ...area,
      sample: {
        type: "canvas-pointer",
        x: null,
        y: null,
        scrollX,
        scrollY: 0,
      },
      session,
    }));
  const cursor: RemoteCursor = {
    id: "maya-tab",
    person: { color: 1, id: "maya", kind: "person", name: "Maya Chen" },
    pointer: { frame: SMALL_DARK, x, y, dx, dy },
  };
  return remoteCursorPlaces([cursor], stage, participating).map(({ x, y }) => [
    x,
    y,
  ]);
}

test("a pointer beside its frame stops where its path first enters a diagonal frame", () => {
  // Half of the way down to (180, 168), the path enters Wide · Light's top.
  assert.deepEqual(tip({ dx: -160, dy: 128 }), [[260, 104]]);
  // The path to (140, 296), inside Last · Light, enters Wide · Light first.
  const reversed = { ...layout, frames: layout.frames.toReversed() };
  for (const stage of [layout, reversed])
    assert.deepEqual(tip({ dx: -200, dy: 256 }, { stage }), [[290, 104]]);
  // The path starts inside its own frame, at (350, 30), and leaves it.
  assert.deepEqual(tip({ x: 10, y: 30, dx: -100, dy: 148 }), [[300, 104]]);
});

test("a pointer's path starts at its document point, held inside the frame after the reader's own scroll", () => {
  // The scroll puts the point 20 pixels left of the frame, at (320, 40).
  assert.deepEqual(tip({ dx: -60, dy: 120 }, { scrollX: 20 }), [[300, 120]]);
});

test("a pointer whose path enters no other frame keeps its offset", () => {
  // In the gap beside Wide · Light, and on its right edge.
  assert.deepEqual(tip({ dx: -20, dy: 100 }), [[320, 140]]);
  assert.deepEqual(tip({ dx: -40, dy: 100 }), [[300, 140]]);
  // From a point inside its own frame.
  assert.deepEqual(tip({ x: 30, y: 20, dx: 0, dy: 80 }), [[370, 100]]);
});

test("a diagonal frame stops only a pointer that would land on a frame, whether or not it takes part", () => {
  for (const idle of [undefined, WIDE_LIGHT]) {
    const at = (dx: number, dy: number) =>
      tip({ dx, dy }, idle ? { idle } : {});
    assert.deepEqual(at(-160, 128), [[260, 104]]);
    // The path crosses Wide · Light and ends in the gap below it.
    assert.deepEqual(at(-160, 192), [[180, 232]]);
    // It ends inside Last · Light, past Wide · Light.
    assert.deepEqual(at(-200, 256), [[290, 104]]);
  }
});
