/** `showMarker` moves the stage to the part of a marker that it places. */

import assert from "node:assert/strict";
import { test } from "node:test";

import { act } from "@testing-library/react";

import type { Box } from "@mokly/frame";
import type { CanvasStageHandle } from "@mokly/ui/canvas-stage";

import type { StageView, StageViewEvent } from "../src/index.js";
import { sheetCentreOffset } from "../src/shell/canvas_sheet_pan.js";
import type { StageFrame } from "../src/shell/canvas_stage_geometry.js";
import { CanvasStageView } from "../src/shell/canvas_stage_view.js";
import { partMiddle } from "../src/shell/marker_reveal.js";

import { registerDom } from "./canvas_frame_fixture.js";
import { flush } from "./data_fakes.js";
import {
  elementHost,
  hostMount,
  screenPath,
  visibleBox,
} from "./frame_element_host_fixture.js";

const DESKTOP = {
  screenPath,
  viewport: "desktop",
  colorScheme: "light",
} as const;

async function settle(): Promise<void> {
  for (let frame = 0; frame < 4; frame += 1)
    await act(async () => {
      await new Promise(requestAnimationFrame);
      await flush();
    });
}

/** The stage draws its section on whole pixels, so a point keeps half of one. */
function assertStands(view: StageView, frame: { x: number; y: number }): void {
  for (const axis of ["x", "y"] as const)
    assert.ok(
      Math.abs(view[axis] - frame[axis]) <= 0.5 / view.zoom,
      `${axis}: ${view[axis]}, not ${frame[axis]}`,
    );
}

/** A viewer with one element marker, whose part stands where `box` gives. */
async function partViewer(
  t: Parameters<typeof elementHost>[0],
  box: () => Box,
  scroll: () => Promise<void> = async () => {},
) {
  const views: StageViewEvent[] = [];
  const mounted = hostMount();
  mounted.listElementBoundaries = async (elements) =>
    elements.map((element) => ({ element, boxes: [box()] }));
  mounted.scrollToElement = scroll;
  const host = await elementHost(t, {
    mounted,
    onStageViewChange: (event) => views.push(event),
  });
  host.update([
    { id: "part", element: host.element, content: <span>pin</span> },
  ]);
  await settle();
  return { host, last: () => views.at(-1)?.view as StageView, views };
}

test("the middle of a marker's part stands at the stage's centre, at the same zoom", async (t) => {
  let scrolls = 0;
  const { host, last, views } = await partViewer(
    t,
    () => visibleBox,
    async () => void (scrolls += 1),
  );
  const { zoom } = last();
  act(() => host.handle().showMarker("part"));
  await settle();
  assert.deepEqual(last().frame, DESKTOP);
  assert.equal(last().zoom, zoom);
  assertStands(last(), { x: 40, y: 40 });
  assert.equal(views.at(-1)?.reader, false);
  assert.equal(scrolls, 0);
});

test("a frame whose page shows another place scrolls to the part before the stage moves", async (t) => {
  let top = 900;
  const { host, last } = await partViewer(
    t,
    () => ({ ...visibleBox, y: top }),
    async () => void (top = 100),
  );
  assert.equal(host.markerStates.at(-1)?.[0]?.status, "hidden");
  act(() => host.handle().showMarker("part"));
  await settle();
  assertStands(last(), { x: 40, y: 110 });
});

test("a page that cannot scroll leaves the stage at the frame's edge nearest the part", async (t) => {
  const { host, last } = await partViewer(
    t,
    () => ({ ...visibleBox, y: 900 }),
    async () => {
      throw new Error("The page is gone.");
    },
  );
  act(() => host.handle().showMarker("part"));
  await settle();
  assertStands(last(), { x: 40, y: 240 });
  assert.deepEqual(host.errors, []);
});

test("a marker that the viewer does not place, and an unknown id, change nothing", async (t) => {
  const { host, views } = await partViewer(t, () => visibleBox);
  host.update([
    {
      id: "gone",
      element: { ...host.element, path: [7], tag: "aside", id: "gone" },
      content: null,
    },
  ]);
  await settle();
  const count = views.length;
  act(() => host.handle().showMarker("gone"));
  act(() => host.handle().showMarker("other"));
  await settle();
  assert.equal(views.length, count);
});

test("the middle covers every drawn box of a part", () => {
  assert.deepEqual(
    partMiddle([
      { x: 10, y: 10, width: 10, height: 10 },
      { x: 0, y: 0, width: 0, height: 0 },
      { x: 50, y: 90, width: 30, height: 20 },
    ]),
    { x: 45, y: 60 },
  );
  assert.equal(partMiddle([]), undefined);
});

test("in the compact layout the part stands in the middle of the canvas above the sheet's place", (t) => {
  registerDom(t);
  const block = (top: number, bottom: number) => {
    const element = document.createElement("div");
    element.getBoundingClientRect = () =>
      new DOMRect(0, top, 420, bottom - top);
    Object.defineProperty(element, "clientHeight", { value: bottom - top });
    return element;
  };
  // The closed sheet's place takes 64% of the stage, from y 336. The free
  // canvas spans y 100 to 336, so its middle is 230px above the centre.
  const offset = sheetCentreOffset(block(48, 100), block(48, 848));
  assert.equal(offset, -230);

  const frame = { ...DESKTOP, viewport: "mobile" } as const;
  const extent = {
    columns: [{ fixed: 0 }, { scaled: 400 }],
    rows: [{ fixed: 0 }, { scaled: 900 }],
  };
  const room = { left: 0, top: 0, width: 420, height: 800 };
  let moved: { x: number; y: number; zoom: number } | undefined;
  const handle = {
    applyHostView(
      move: Parameters<
        NonNullable<CanvasStageHandle<StageFrame>["applyHostView"]>
      >[0],
      revision?: number,
    ) {
      assert.equal(revision, undefined);
      moved = move({ x: 0, y: 0, zoom: 1, placedBy: "fit" }, extent, room, [
        { key: "mobile", node: null, frame, column: 0, row: 0 },
      ] as never);
    },
  } as unknown as CanvasStageHandle<StageFrame>;
  new CanvasStageView(
    [],
    handle,
    () => true,
    undefined,
    () => offset,
  ).showPoint(frame, { x: 100, y: 200 });
  assert.deepEqual(moved && { x: moved.x, y: moved.y, zoom: moved.zoom }, {
    x: 210 - 100,
    y: 400 - 230 - 200,
    zoom: 1,
  });
});
