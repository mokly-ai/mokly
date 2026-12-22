import assert from "node:assert/strict";
import test from "node:test";

import { canvasInputFixture } from "./canvas_input_fixture.js";

test("canvas scroll takes a plain wheel from the page, sums it per mode, and turns Shift horizontal", (t) => {
  const heard: string[] = [];
  const { runtime, win, button, wheel, flush, events } = canvasInputFixture(
    t,
    (doc) => doc.addEventListener("wheel", () => heard.push("document"), true),
  );
  runtime.__subscribe(["canvas-scroll"]);
  win.addEventListener("wheel", () => heard.push("window"), true);
  button.addEventListener("wheel", () => heard.push("button"));
  assert.equal(wheel({ deltaX: 3, deltaY: 7 }), true);
  assert.equal(wheel({ shiftKey: true, deltaY: 5 }), true);
  assert.equal(wheel({ deltaMode: 1, deltaY: 2 }), true);
  assert.deepEqual(heard, []);
  assert.equal(wheel({ ctrlKey: true, deltaY: 9 }), false);
  assert.deepEqual(heard, ["window", "document", "button"]);
  assert.deepEqual(events, []);
  flush();
  assert.deepEqual(events.splice(0), [
    { type: "canvas-scroll", deltaX: 8, deltaY: 7, deltaMode: 0 },
  ]);
  flush();
  assert.deepEqual(events, [
    { type: "canvas-scroll", deltaX: 0, deltaY: 2, deltaMode: 1 },
  ]);

  events.length = 0;
  heard.length = 0;
  runtime.__inspect(true);
  assert.equal(wheel({ deltaX: -3, deltaY: 8 }), true);
  flush();
  assert.deepEqual(events, [
    { type: "canvas-scroll", deltaX: -3, deltaY: 8, deltaMode: 0 },
  ]);
  assert.deepEqual(heard, []);
});

test("canvas scroll sends nothing for a batch that sums to zero", (t) => {
  const { runtime, wheel, flush, events } = canvasInputFixture(t);
  runtime.__subscribe(["canvas-scroll"]);
  wheel({ deltaX: 4, deltaY: -6 });
  wheel({ deltaX: -4, deltaY: 6 });
  flush();
  assert.deepEqual(events, []);
});

test("unsubscribing from canvas scroll gives the wheel back to the page and drops pending scroll", (t) => {
  const { runtime, wheel, flush, events } = canvasInputFixture(t);
  runtime.__subscribe(["canvas-scroll", "canvas-wheel"]);
  wheel({ deltaY: 12 });
  runtime.__subscribe(["canvas-wheel"]);
  assert.equal(wheel({ deltaY: 4 }), false);
  runtime.__subscribe(["canvas-scroll", "canvas-wheel"]);
  flush();
  assert.deepEqual(events, []);
});

test("canvas press reports a primary or touch press at once and leaves it to the page", (t) => {
  const { runtime, press, events } = canvasInputFixture(t);
  runtime.__subscribe(["canvas-press"]);
  assert.equal(press({ pointerType: "mouse", button: 0 }), false);
  assert.equal(press({ pointerType: "mouse", button: 2 }), false);
  assert.equal(press({ pointerType: "touch", button: 0 }), false);
  assert.deepEqual(events.splice(0), [
    { type: "canvas-press" },
    { type: "canvas-press" },
  ]);
  runtime.__subscribe([]);
  press({ pointerType: "mouse", button: 0 });
  assert.deepEqual(events, []);
});

test("canvas scroll and zoom report in every animation frame, also faster than 60 per second", (t) => {
  const { runtime, wheel, flush, events } = canvasInputFixture(t);
  runtime.__subscribe(["canvas-scroll", "canvas-wheel"]);
  flush();
  for (const elapsed of [8, 8, 16.6, 8]) {
    wheel({ deltaY: 4 });
    flush(elapsed);
    assert.deepEqual(events.splice(0), [
      { type: "canvas-scroll", deltaX: 0, deltaY: 4, deltaMode: 0 },
    ]);
    wheel({ ctrlKey: true, deltaY: 2, clientX: 5, clientY: 6 });
    flush(elapsed);
    assert.deepEqual(events.splice(0), [
      { type: "canvas-wheel", deltaY: 2, deltaMode: 0, x: 5, y: 6 },
    ]);
  }
});
