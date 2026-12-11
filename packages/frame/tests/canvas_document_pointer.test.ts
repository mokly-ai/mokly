import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";

import { canvasInputFixture } from "./canvas_input_fixture.js";

function pointerFixture(t: TestContext) {
  const fixture = canvasInputFixture(t);
  const { doc, win, button } = fixture;
  return {
    ...fixture,
    move(clientX: number, clientY: number, pointerType = "mouse") {
      return button.dispatchEvent(
        new win.PointerEvent("pointermove", {
          clientX,
          clientY,
          pointerType,
          bubbles: true,
          cancelable: true,
        }),
      );
    },
    leave(target: EventTarget = doc.documentElement, pointerType = "mouse") {
      return target.dispatchEvent(
        new win.PointerEvent("pointerleave", { pointerType }),
      );
    },
    scroll(x: number, y: number) {
      doc.documentElement.scrollLeft = x;
      doc.documentElement.scrollTop = y;
      return doc.dispatchEvent(new win.Event("scroll", { bubbles: true }));
    },
  };
}

test("canvas-pointer reports the latest document point once per permitted animation frame", (t) => {
  const { runtime, doc, button, move, scroll, flush, events, frames } =
    pointerFixture(t);
  const heard: string[] = [];
  button.addEventListener("pointermove", (event) => heard.push(event.type));
  doc.addEventListener("scroll", (event) => heard.push(event.type));
  assert.equal(scroll(19, 44), true);
  runtime.__subscribe(["canvas-pointer"]);
  assert.deepEqual(events, []);
  flush(8);
  assert.deepEqual(events.splice(0), [
    { type: "canvas-pointer", x: null, y: null, scrollX: 19, scrollY: 44 },
  ]);

  assert.equal(move(27, 31), true);
  assert.equal(move(30, 35, "pen"), true);
  assert.deepEqual(heard, ["scroll", "pointermove", "pointermove"]);
  assert.deepEqual(events, []);
  assert.equal(frames.size, 1);
  flush(8);
  assert.deepEqual(events, []);
  flush(9);
  assert.deepEqual(events.splice(0), [
    { type: "canvas-pointer", x: 49, y: 79, scrollX: 19, scrollY: 44 },
  ]);

  assert.equal(scroll(23, 66), true);
  flush();
  assert.deepEqual(events, [
    { type: "canvas-pointer", x: 53, y: 101, scrollX: 23, scrollY: 66 },
  ]);
});

test("canvas-pointer ignores touch and child exits and reports scroll after the pointer leaves", (t) => {
  const { runtime, doc, win, button, move, leave, scroll, flush, events } =
    pointerFixture(t);
  move(17, 28);
  flush();
  assert.deepEqual(events, []);
  runtime.__subscribe(["canvas-pointer"]);
  flush();
  assert.deepEqual(events.splice(0), [
    { type: "canvas-pointer", x: 17, y: 28, scrollX: 0, scrollY: 0 },
  ]);

  leave(button);
  move(75, 80, "touch");
  leave(doc.documentElement, "touch");
  button.dispatchEvent(new win.Event("scroll"));
  flush();
  assert.deepEqual(events, []);

  leave();
  flush();
  assert.deepEqual(events.splice(0), [
    { type: "canvas-pointer", x: null, y: null, scrollX: 0, scrollY: 0 },
  ]);
  scroll(12, 34);
  flush();
  assert.deepEqual(events.splice(0), [
    { type: "canvas-pointer", x: null, y: null, scrollX: 12, scrollY: 34 },
  ]);

  move(6, 7);
  runtime.__subscribe([]);
  flush();
  assert.deepEqual(events, []);
  runtime.__subscribe(["canvas-pointer"]);
  flush();
  assert.deepEqual(events.splice(0), [
    { type: "canvas-pointer", x: 18, y: 41, scrollX: 12, scrollY: 34 },
  ]);
  move(8, 9);
  runtime.__dispose();
  flush();
  assert.deepEqual(events, []);
});
