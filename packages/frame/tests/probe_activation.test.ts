import assert from "node:assert/strict";
import test from "node:test";

import {
  inner,
  innerBox,
  repeatedBox,
  runtimeFixture,
} from "./probe_runtime_fixture.js";

test("a click without a pointer position reports the activated instance", (t) => {
  const { doc, events, runtime, win } = runtimeFixture(t);
  runtime.__subscribe(["click"]);
  const button = doc.querySelector('[data-box="inner"]')!;

  button.dispatchEvent(new win.MouseEvent("click", { bubbles: true }));

  assert.deepEqual(events, [
    { type: "click", key: inner, boxes: [innerBox, repeatedBox] },
  ]);
});

test("a right-button auxclick emits no instance click and keeps its default action", (t) => {
  const { doc, events, runtime, win } = runtimeFixture(t);
  runtime.__subscribe(["click"]);
  runtime.__highlight([inner], "pick");
  const button = doc.querySelector('[data-box="inner"]')!;
  const event = new win.MouseEvent("auxclick", {
    bubbles: true,
    cancelable: true,
    button: 2,
    clientX: 25,
    clientY: 25,
    detail: 1,
  });

  button.dispatchEvent(event);

  assert.deepEqual(events, []);
  assert.equal(event.defaultPrevented, false);
});

test("a pick cancels and reports a middle click before document capture", (t) => {
  let captured = 0;
  const { doc, events, runtime, win } = runtimeFixture(
    t,
    undefined,
    undefined,
    undefined,
    false,
    (doc) => doc.addEventListener("auxclick", () => captured++, true),
  );
  runtime.__subscribe(["click"]);
  runtime.__highlight([inner], "pick");
  const button = doc.querySelector('[data-box="inner"]')!;
  const event = new win.MouseEvent("auxclick", {
    bubbles: true,
    cancelable: true,
    button: 1,
    clientX: 25,
    clientY: 25,
    detail: 1,
  });

  button.dispatchEvent(event);

  assert.equal(event.defaultPrevented, true);
  assert.deepEqual(events, [
    { type: "click", key: inner, boxes: [innerBox, repeatedBox] },
  ]);
  assert.equal(captured, 0);
});
