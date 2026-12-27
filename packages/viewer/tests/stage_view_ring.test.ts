import assert from "node:assert/strict";
import { test } from "node:test";

import type {
  CanvasStageHandle,
  CanvasView,
  CanvasViewCommit,
} from "@mokly/ui/canvas-stage";

import type { FrameRef, StageView } from "../src/index.js";
import type { StageFrame } from "../src/shell/canvas_stage_geometry.js";
import { CanvasStageView } from "../src/shell/canvas_stage_view.js";

import { DESKTOP } from "./stage_presence_fixture.js";

/*
 * Readers who follow each other in a ring: each stage takes the view that the
 * one before it reports. The canvas draws on whole pixels, so stages whose
 * centres or frames differ by a part of a pixel round the same view in
 * different ways.
 */

const DARK: FrameRef = { ...DESKTOP, colorScheme: "dark" };

/** One reader's stage of `width` CSS pixels, with its frame at `left`. */
function stage(width: number, left = 0) {
  let extent: CanvasViewCommit["extent"] = {
    columns: [{ fixed: left }, { scaled: 1280 }],
    rows: [{ fixed: 40 }, { scaled: 800 }],
  };
  const frameOf = (frame: FrameRef, column = 0, width?: number) =>
    [
      { key: "home", node: null, frame, column, row: 0, width },
    ] as unknown as StageFrame[];
  let frames = frameOf(DESKTOP);
  let room = { left: 0, top: 0, width, height: width - 200 };
  let view: CanvasView = { x: 20, y: 20, zoom: 1, placedBy: "fit" };
  let readerRevision = 0;
  const commit = () =>
    tracker.update({ extent, stage: room, view, readerRevision });
  const handle: Pick<CanvasStageHandle<StageFrame>, "applyHostView"> = {
    applyHostView(move) {
      const next = move(view, extent, room, frames);
      if (next === view) return;
      view = next;
      commit();
    },
  };
  const tracker = new CanvasStageView(
    frames,
    handle as CanvasStageHandle<StageFrame>,
    () => true,
    undefined,
    () => 0,
  );
  commit();
  return {
    /** The reader moves the stage. */
    move(x: number, y: number, zoom: number) {
      view = { x, y, zoom, placedBy: "reader" };
      readerRevision += 1;
      commit();
    },
    /** Give the frame that shows another place in the section. */
    place(fixed: number) {
      extent = { ...extent, columns: [{ fixed }, { scaled: 1280 }] };
      commit();
    },
    /**
     * Show the frame at `left` and `width` wide beside a dark one, which
     * always starts at 300.
     */
    pair(left: number, width: number) {
      const columns = [left, 200, 100 - left, 400].map((length, index) =>
        index % 2 ? { scaled: length } : { fixed: length },
      );
      extent = { ...extent, columns };
      frames = [...frameOf(DESKTOP, 0, width), ...frameOf(DARK, 1)];
      tracker.frames = frames;
      commit();
    },
    resize(to: number) {
      room = { ...room, width: to };
      commit();
    },
    /** Show another frame in the place of the one that shows. */
    show(frame: FrameRef) {
      frames = frameOf(frame);
      tracker.frames = frames;
    },
    report(): StageView {
      const event = tracker.readView();
      assert.ok(event.view);
      return event.view;
    },
    follow: (leader: StageView) => tracker.setView(leader),
    drawn: () => [Math.round(view.x), Math.round(view.y), view.zoom],
  };
}

type Stage = ReturnType<typeof stage>;

/** Pass the views around the ring. Answer where each stage stands. */
function round(ring: readonly Stage[]) {
  ring.forEach((leader, index) =>
    ring[(index + 1) % ring.length]!.follow(leader.report()),
  );
  return ring.map((each) => each.drawn());
}

for (const [name, sizes] of [
  ["a pair with an even and an odd stage", [[900], [901]]],
  ["a ring of three with one odd stage", [[900], [901], [1200]]],
  [
    "a ring of three whose frames stand a third of a pixel apart",
    [
      [900, 1 / 3],
      [901, 2 / 3],
      [1201, 0],
    ],
  ],
] as const)
  for (const zoom of [0.5, 1, 2])
    test(`${name} rests at ${zoom * 100}% after a move and after a resize`, () => {
      const ring = sizes.map(([width, left]) => stage(width, left));
      ring[0]!.move(51, 37, zoom);
      const moved = round(ring);
      for (let turn = 0; turn < 20; turn += 1)
        assert.deepEqual(round(ring), moved);

      ring[1]!.resize(1003);
      round(ring);
      const resized = round(ring);
      for (let turn = 0; turn < 20; turn += 1)
        assert.deepEqual(round(ring), resized);
    });

test("a view of a hidden frame gives its zoom alone, and never its point once the frame shows", () => {
  const reader = stage(900);
  reader.follow({ frame: DARK, zoom: 2, x: 0, y: 0 });
  const measured = reader.report();
  assert.equal(measured.zoom, 2);
  assert.notDeepEqual([measured.x, measured.y], [0, 0]);

  reader.show(DARK);
  assert.deepEqual(reader.report(), { ...measured, frame: DARK });
});

test("a view of a frame that then hides reports a measured point", () => {
  const reader = stage(901);
  reader.follow({ frame: DESKTOP, zoom: 1, x: 400, y: 201 });
  assert.deepEqual([reader.report().x, reader.report().y], [400, 201]);

  reader.show(DARK);
  assert.deepEqual(reader.report(), {
    frame: DARK,
    zoom: 1,
    x: 399.5,
    y: 200.5,
  });
});

for (const [name, change] of [
  ["a pan across", (reader) => reader.move(52, 51, 1)],
  ["a pan down", (reader) => reader.move(51, 52, 1)],
  ["a zoom", (reader) => reader.move(51, 51, 1.5)],
  ["a resize", (reader) => reader.resize(903)],
  ["another place of the frame", (reader) => reader.place(7)],
  [
    "a pan there and back",
    (reader) => {
      reader.move(80, 51, 1);
      reader.move(51, 51, 1);
    },
  ],
] satisfies [string, (reader: Stage) => void][])
  test(`${name} after the host's view reports a measured point`, () => {
    const fresh = stage(901);
    fresh.move(51, 51, 1);
    const reader = stage(901);
    reader.follow({ ...fresh.report(), x: fresh.report().x + 0.25 });
    assert.deepEqual(reader.drawn(), [51, 51, 1]);
    assert.notEqual(reader.report().x, fresh.report().x);

    change(fresh);
    change(reader);
    assert.deepEqual(reader.report(), fresh.report());
  });

for (const [name, x, left, width] of [
  ["whose frame narrows until another is nearer", 240, 0, 100],
  ["whose frame moves while the nearest one stays", 400, 10, 200],
] as const)
  test(`a host's view ${name} reports a measured point`, () => {
    const reader = stage(901);
    reader.pair(0, 200);
    reader.follow({ frame: DESKTOP, zoom: 1, x, y: 100 });
    assert.deepEqual([reader.report().frame, reader.report().x], [DESKTOP, x]);

    reader.pair(left, width);
    const { frame, x: measured } = reader.report();
    assert.deepEqual([frame, measured], [DARK, x - 300 - 0.5]);
  });
