import assert from "node:assert/strict";
import { test } from "node:test";

import { wheelZoom, type CanvasStageHandle } from "@mokly/ui/canvas-stage";

import {
  framePagePoint,
  isCanvasInput,
  routeFrameInput,
  type CanvasGestureEvent,
  type CanvasInputTarget,
} from "../src/shell/canvas_input.js";
import { routeCanvasFrameKey } from "../src/shell/shell_key_bindings.js";
import type { FrameCanvasKey } from "../src/shell/shell_keys.js";

/** A box on the page, as `getBoundingClientRect` gives it. */
function box(left: number, top: number, width: number, height: number) {
  return {
    bottom: top + height,
    height,
    left,
    right: left + width,
    top,
    width,
  };
}

/**
 * A frame of 1280 × 800 that the canvas draws at half size, 100px from the
 * page's left and 50px from its top, with a border of `border` pixels.
 */
function frame(border = 0): HTMLIFrameElement {
  const outer = { width: 1280 + 2 * border, height: 800 + 2 * border };
  return {
    clientLeft: border,
    clientTop: border,
    getBoundingClientRect: () =>
      box(100, 50, outer.width / 2, outer.height / 2),
    offsetHeight: outer.height,
    offsetWidth: outer.width,
  } as unknown as HTMLIFrameElement;
}

/** A canvas 600px tall at a zoom of 0.5, whose handle records each call. */
function target() {
  const calls: unknown[][] = [];
  const handle: CanvasStageHandle = {
    fit: () => calls.push(["fit"]),
    holdHand: () => {
      calls.push(["holdHand"]);
      return false;
    },
    releaseHand: () => calls.push(["releaseHand"]),
    panBy: (dx, dy, by) => calls.push(["panBy", dx, dy, by]),
    run: (command) => calls.push(["run", command]),
    zoomAt: (factor, x, y) => calls.push(["zoomAt", factor, x, y]),
    zoomBy: (factor) => calls.push(["zoomBy", factor]),
    zoomIn: () => calls.push(["zoomIn"]),
    zoomOut: () => calls.push(["zoomOut"]),
    zoomTo: (zoom) => calls.push(["zoomTo", zoom]),
    zoomToBox: (box) => calls.push(["zoomToBox", box]),
  };
  const control: CanvasInputTarget = {
    canvas: { current: { clientHeight: 600 } },
    handle: { current: handle },
  };
  return { calls, control };
}

test("a point of a frame's viewport maps to the page through the frame's box and scale", () => {
  assert.deepEqual(framePagePoint(frame(), { x: 0, y: 0 }), { x: 100, y: 50 });
  assert.deepEqual(framePagePoint(frame(), { x: 200, y: 100 }), {
    x: 200,
    y: 100,
  });
  // The viewport starts inside the frame's border, which scales too.
  assert.deepEqual(framePagePoint(frame(4), { x: 200, y: 100 }), {
    x: 202,
    y: 102,
  });
});

test("a forwarded wheel zooms about its point in the frame at the canvas's wheel rate", () => {
  const { calls, control } = target();
  for (const [deltaY, deltaMode] of [
    [-40, 0],
    [-3, 1],
    [1, 2],
  ] as const)
    routeFrameInput(
      control,
      { type: "canvas-wheel", deltaY, deltaMode, x: 200, y: 100 },
      frame(),
    );
  // Lines count 16 pixels and pages the canvas's height, as its own wheel;
  // (200, 100) in the frame stands at (200, 100) on the page.
  assert.deepEqual(calls, [
    ["zoomAt", wheelZoom(1, -40), 200, 100],
    ["zoomAt", wheelZoom(1, -48), 200, 100],
    ["zoomAt", wheelZoom(1, 600), 200, 100],
  ]);
});

test("the forwarded plain wheel of a frame that is not active pans the canvas at the canvas's wheel rate", () => {
  const { calls, control } = target();
  for (const [deltaX, deltaY, deltaMode] of [
    [3, 40, 0],
    [-2, 3, 1],
    [1, -1, 2],
  ] as const)
    routeFrameInput(
      control,
      { type: "canvas-scroll", deltaX, deltaY, deltaMode },
      frame(),
    );
  // The canvas moves against the wheel, as its own wheel moves it. Lines
  // count 16 pixels and pages the canvas's height.
  assert.deepEqual(calls, [
    ["panBy", -3, -40, "reader"],
    ["panBy", 32, -48, "reader"],
    ["panBy", -600, 600, "reader"],
  ]);
});

test("a forwarded pinch zooms by its scale about its point, and a key runs its command", () => {
  const { calls, control } = target();
  routeFrameInput(
    control,
    { type: "canvas-pinch", scale: 1.25, x: 0, y: 0 },
    frame(),
  );
  for (const key of ["zoom-in", "zoom-out", "zoom-100", "fit"] as const)
    routeCanvasFrameKey(
      { type: "canvas-key", key },
      undefined,
      frame(),
      control.handle.current,
    );
  assert.deepEqual(calls, [
    ["zoomAt", 1.25, 100, 50],
    ["run", "zoom-in"],
    ["run", "zoom-out"],
    ["run", "actual-size"],
    ["run", "fit"],
  ]);
});

/**
 * A canvas whose handle records what it is asked to do, for input from a
 * frame that the route does not know.
 */
function canvasWithoutFrame() {
  const calls: (readonly [string, number | string])[] = [];
  const handle: CanvasStageHandle = {
    fit: () => calls.push(["fit", ""]),
    holdHand: () => {
      calls.push(["holdHand", ""]);
      return false;
    },
    releaseHand: () => calls.push(["releaseHand", ""]),
    panBy: () => calls.push(["panBy", ""]),
    run: (command) => calls.push(["run", command]),
    zoomAt: (factor) => calls.push(["zoomAt", factor]),
    zoomBy: (factor) => calls.push(["zoomBy", factor]),
    zoomIn: () => calls.push(["zoomIn", ""]),
    zoomOut: () => calls.push(["zoomOut", ""]),
    zoomTo: (value) => calls.push(["zoomTo", value]),
    zoomToBox: () => calls.push(["zoomToBox", ""]),
  };
  const control = {
    canvas: { current: { clientHeight: 500 } },
    handle: { current: handle },
  };
  return {
    calls,
    route: (event: CanvasGestureEvent) => routeFrameInput(control, event, null),
    routeKey: (key: FrameCanvasKey) =>
      routeCanvasFrameKey({ type: "canvas-key", key }, undefined, null, handle),
  };
}

test("a canvas key from inside a frame runs the canvas's own command", () => {
  const canvas = canvasWithoutFrame();
  for (const key of ["zoom-in", "zoom-out", "zoom-100", "fit"] as const)
    canvas.routeKey(key);
  assert.deepEqual(canvas.calls, [
    ["run", "zoom-in"],
    ["run", "zoom-out"],
    ["run", "actual-size"],
    ["run", "fit"],
  ]);
});

test("a pinch and a zoom wheel from a frame that the route does not know zoom the canvas by their factor about the stage's centre", () => {
  const canvas = canvasWithoutFrame();
  canvas.route({ type: "canvas-pinch", scale: 1.25, x: 10, y: 20 });
  // The wheel zooms by e to the power of minus 0.008 for each pixel; a line
  // is 16 pixels, and a page the canvas's height.
  for (const [deltaY, deltaMode] of [
    [-50, 0],
    [3, 1],
    [1, 2],
  ] as const)
    canvas.route({ type: "canvas-wheel", deltaY, deltaMode, x: 0, y: 0 });
  const [pinch, ...wheels] = canvas.calls.map(([, value]) => Number(value));
  assert.ok(Math.abs(pinch! - 1.25) < 1e-9, `pinch ${pinch}`);
  // e to the power of 0.4, of minus 0.384 and of minus 4.
  const expected = [1.491824698, 0.681131427, 0.018315639];
  wheels.forEach((zoom, index) =>
    assert.ok(
      Math.abs(zoom - expected[index]!) < 1e-8,
      `wheel ${index}: ${zoom} is not ${expected[index]}`,
    ),
  );
  assert.deepEqual(
    canvas.calls.map(([name]) => name),
    ["zoomBy", "zoomBy", "zoomBy", "zoomBy"],
  );
});

test("only the canvas events of a frame count as canvas input", () => {
  for (const event of [
    { type: "canvas-wheel", deltaY: 1, deltaMode: 0, x: 0, y: 0 },
    { type: "canvas-pinch", scale: 2, x: 0, y: 0 },
    { type: "canvas-key", key: "fit" },
    { type: "canvas-focus", visible: true },
    { type: "canvas-blur" },
  ] as const)
    assert.equal(isCanvasInput(event), true, event.type);
  for (const event of [
    { type: "geometry" },
    { type: "hover", key: null, boxes: [] },
    { type: "error", code: "limit" },
  ] as const)
    assert.equal(isCanvasInput(event), false, event.type);
});
