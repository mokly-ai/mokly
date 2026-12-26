/**
 * The canvas's hand and its zoom to a box of the page, through the handle
 * that a host receives.
 */
import "./dom.js";

import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { act, render, screen } from "@testing-library/react";
import { createRef } from "react";

import {
  CanvasStage,
  type CanvasStageHandle,
} from "../src/canvas-stage/canvas-stage.js";

import { SECTION, laidOut, placed, zoomText } from "./canvas-stage-fixture.js";
import { assertSameElement } from "./dom-assertions.js";

/** A canvas element whose `:hover` state the test sets. */
function hoverable(t: TestContext, canvas: Element) {
  const pointer = { over: false };
  const matches = canvas.matches.bind(canvas);
  t.mock.method(canvas, "matches", (selector: string) =>
    selector === ":hover" ? pointer.over : matches(selector),
  );
  return pointer;
}

function press(target: Element, type: string, x: number, y: number): void {
  act(() => {
    target.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        button: 0,
        clientX: x,
        clientY: y,
        pointerId: 1,
        pointerType: "mouse",
      }),
    );
  });
}

test("the hand starts over the canvas, pans with a drag, selects nothing with a press, and ends on release", (t) => {
  const handle = createRef<CanvasStageHandle>();
  let emptyClicks = 0;
  const { container } = render(
    <CanvasStage
      canvasRef={laidOut}
      onEmptyClick={() => (emptyClicks += 1)}
      ref={handle}
      section={SECTION}
    />,
  );
  const canvas = container.firstElementChild!;
  const pointer = hoverable(t, canvas);
  const hand = () => container.querySelector(".mbk-canvas-hand");
  assert.equal(handle.current?.holdHand(), false, "the pointer is elsewhere");
  assertSameElement(hand(), null);
  pointer.over = true;
  let held: boolean | undefined;
  act(() => {
    held = handle.current?.holdHand();
  });
  assert.equal(held, true);
  const layer = hand();
  assert.ok(layer);
  // A press without movement on the hand clears nothing.
  press(layer, "pointerdown", 100, 100);
  press(layer, "pointerup", 100, 100);
  act(() => layer.dispatchEvent(new MouseEvent("click", { bubbles: true })));
  assert.equal(emptyClicks, 0);
  // A drag on the hand pans the canvas.
  assert.equal(placed(container), "translate(330px, 16px)");
  press(layer, "pointerdown", 100, 100);
  press(layer, "pointermove", 140, 130);
  press(layer, "pointerup", 140, 130);
  assert.equal(placed(container), "translate(370px, 46px)");
  act(() => handle.current?.releaseHand());
  assertSameElement(hand(), null);
});

test("releasing the hand ends a press on it, moved or not, so a held button pans nothing and the next click on Zoom in acts", (t) => {
  const handle = createRef<CanvasStageHandle>();
  const { container } = render(
    <CanvasStage canvasRef={laidOut} ref={handle} section={SECTION} />,
  );
  const canvas = container.firstElementChild!;
  hoverable(t, canvas).over = true;
  const hand = () => container.querySelector(".mbk-canvas-hand");
  act(() => void handle.current?.holdHand());
  let layer = hand();
  assert.ok(layer);
  press(layer, "pointerdown", 100, 100);
  press(layer, "pointermove", 140, 130);
  assert.equal(placed(container), "translate(370px, 46px)");
  // Space goes up before the button, and the layer leaves. Chromium sends no
  // click for the press whose target left. Safari and Firefox send it to the
  // canvas, which the next test covers.
  act(() => handle.current?.releaseHand());
  press(canvas, "pointermove", 160, 150);
  press(canvas, "pointerup", 160, 150);
  assert.equal(placed(container), "translate(370px, 46px)");
  assert.equal(zoomText(), "38%");
  act(() =>
    screen
      .getByRole("button", { name: "Zoom in" })
      .dispatchEvent(new MouseEvent("click", { bubbles: true })),
  );
  // One step of 1.25 from the fitted 638 / 1688.
  assert.equal(zoomText(), "47%");

  // A press below the drag threshold ends with the hand too.
  act(() => void handle.current?.holdHand());
  layer = hand();
  assert.ok(layer);
  press(layer, "pointerdown", 100, 100);
  press(layer, "pointermove", 102, 101);
  act(() => handle.current?.releaseHand());
  const before = placed(container);
  press(canvas, "pointermove", 140, 130);
  press(canvas, "pointerup", 140, 130);
  assert.equal(placed(container), before);
});

test("the click of a press that the hand ended clears nothing, moved or not, and a later click on the empty canvas clears", (t) => {
  const handle = createRef<CanvasStageHandle>();
  let emptyClicks = 0;
  const { container } = render(
    <CanvasStage
      canvasRef={laidOut}
      onEmptyClick={() => (emptyClicks += 1)}
      ref={handle}
      section={SECTION}
    />,
  );
  const canvas = container.firstElementChild!;
  hoverable(t, canvas).over = true;
  const click = (target: Element) =>
    act(() => target.dispatchEvent(new MouseEvent("click", { bubbles: true })));
  // A drag, a press below the drag threshold, and a press that never moves.
  for (const [x, y] of [
    [140, 130],
    [102, 101],
    [100, 100],
  ] as const) {
    act(() => void handle.current?.holdHand());
    const layer = container.querySelector(".mbk-canvas-hand");
    assert.ok(layer);
    press(layer, "pointerdown", 100, 100);
    press(layer, "pointermove", x, y);
    // Space goes up before the button. Safari and Firefox then send the
    // click of the press to the canvas, which keeps its pointer.
    act(() => handle.current?.releaseHand());
    press(canvas, "pointerup", x, y);
    click(canvas);
    assert.equal(emptyClicks, 0, `a press that ends at ${x}, ${y}`);
  }
  press(canvas, "pointerdown", 20, 20);
  press(canvas, "pointerup", 20, 20);
  click(canvas);
  assert.equal(emptyClicks, 1, "a press and a click on the empty canvas");
  click(screen.getByRole("button", { name: "Zoom in" }));
  assert.equal(zoomText(), "47%");
});

test("a canvas without a section takes no hand", (t) => {
  const handle = createRef<CanvasStageHandle>();
  const { container } = render(
    <CanvasStage canvasRef={laidOut} ref={handle} />,
  );
  hoverable(t, container.firstElementChild!).over = true;
  assert.equal(handle.current?.holdHand(), false);
});

test("the handle zooms to a box of the page, whose place the canvas's box gives", (t) => {
  // The Light Mobile frame at the fitted zoom: 638 / 1688 of its 390 × 844.
  const zoom = 638 / 1688;
  const left = 330 + 22 + 1280 * zoom + 44;
  const frame = { left, top: 16 + 64, width: 390 * zoom, height: 844 * zoom };
  const atOrigin = createRef<CanvasStageHandle>();
  const first = render(
    <CanvasStage canvasRef={laidOut} ref={atOrigin} section={SECTION} />,
  );
  act(() => atOrigin.current?.zoomToBox(frame));
  // The frame's 844px height fills the stage less its margins: 772 / 844.
  assert.equal(zoomText(), "91%");
  const zoomed = placed(first.container);
  first.unmount();

  // A canvas 50px right and 20px down of the page's top left draws the box
  // of the page 50px and 20px further.
  const moved = createRef<CanvasStageHandle>();
  const second = render(
    <CanvasStage canvasRef={laidOut} ref={moved} section={SECTION} />,
  );
  t.mock.method(
    second.container.firstElementChild!,
    "getBoundingClientRect",
    () => DOMRect.fromRect({ x: 50, y: 20, width: 1440, height: 900 }),
  );
  act(() =>
    moved.current?.zoomToBox({
      ...frame,
      left: frame.left + 50,
      top: frame.top + 20,
    }),
  );
  assert.equal(placed(second.container), zoomed);
});
