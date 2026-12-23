import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, render } from "@testing-library/react";
import { createRef } from "react";

import { CanvasFrame } from "../src/canvas-frame/canvas-frame.js";
import {
  CanvasStage,
  type CanvasStageHandle,
  type CanvasStageSection,
} from "../src/canvas-stage/canvas-stage.js";

import { SECTION, laidOut, placed } from "./canvas-stage-fixture.js";

const SHIELD = "data-canvas-wheeling";

/** The section whose first frame's wheel pans the canvas when `pans`. */
function section(pans: boolean): CanvasStageSection {
  return {
    ...SECTION,
    frames: SECTION.frames.map((frame, index) =>
      index === 0
        ? {
            ...frame,
            node: (
              <CanvasFrame
                height={800}
                kind="desktop"
                label="Desktop · Light"
                scheme="light"
                wheelPans={pans}
                width={1280}
              >
                <i />
              </CanvasFrame>
            ),
          }
        : frame,
    ),
  };
}

function wheel(canvas: Element): void {
  act(() => {
    canvas.dispatchEvent(
      new WheelEvent("wheel", { bubbles: true, cancelable: true, deltaY: 20 }),
    );
  });
}

function pointer(
  target: Element,
  type: string,
  [x, y]: [number, number],
  { buttons = 0, movement = 0 } = {},
): void {
  const event = new PointerEvent(type, {
    bubbles: true,
    button: 0,
    buttons,
    clientX: x,
    clientY: y,
    pointerId: 1,
    pointerType: "mouse",
  });
  Object.defineProperty(event, "movementX", { value: movement });
  Object.defineProperty(event, "movementY", { value: 0 });
  act(() => {
    target.dispatchEvent(event);
  });
}

test("the wheel shields the frames until the pointer moves, and a move that the browser makes up keeps the shield", () => {
  const { container } = render(
    <CanvasStage canvasRef={laidOut} section={section(true)} />,
  );
  const canvas = container.firstElementChild!;
  assert.equal(canvas.hasAttribute(SHIELD), false);
  assert.equal(
    container
      .querySelector(".mbk-canvas-frame")
      ?.getAttribute("data-wheel-pans"),
    "",
  );
  wheel(canvas);
  assert.equal(canvas.hasAttribute(SHIELD), true);
  pointer(canvas, "pointermove", [400, 300]);
  assert.equal(canvas.hasAttribute(SHIELD), true);
  pointer(canvas, "pointermove", [401, 300], { movement: 1 });
  assert.equal(canvas.hasAttribute(SHIELD), false);
});

test("a reader's move through the handle shields the frames, and a host's move does not", () => {
  const handle = createRef<CanvasStageHandle>();
  const { container } = render(
    <CanvasStage canvasRef={laidOut} ref={handle} section={section(true)} />,
  );
  const canvas = container.firstElementChild!;
  const steps: [() => void, boolean][] = [
    [() => handle.current?.panBy(0, 40, "host"), false],
    [() => handle.current?.panBy(0, 40), true],
    [() => handle.current?.zoomAt(1.2, 400, 300), true],
    [() => handle.current?.zoomBy(1.2), true],
  ];
  for (const [step, shielded] of steps) {
    act(step);
    assert.equal(canvas.hasAttribute(SHIELD), shielded);
    pointer(canvas, "pointermove", [400, 300], { movement: 1 });
  }
});

test("while shielded, a press on a frame whose wheel pans moves nothing, and its release lowers the shield", () => {
  const { container } = render(
    <CanvasStage canvasRef={laidOut} section={section(true)} />,
  );
  const canvas = container.firstElementChild!;
  const box = container.querySelector(".mbk-canvas-frame-document")!;
  wheel(canvas);
  const before = placed(container);
  pointer(box, "pointerdown", [400, 300], { buttons: 1 });
  pointer(canvas, "pointermove", [440, 330], { buttons: 1, movement: 40 });
  assert.equal(canvas.hasAttribute(SHIELD), true);
  pointer(canvas, "pointerup", [440, 330]);
  assert.equal(placed(container), before);
  assert.equal(canvas.hasAttribute(SHIELD), false);
});

test("the shield leaves a frame whose wheel scrolls its page, so a drag that reaches its box pans", () => {
  const { container } = render(
    <CanvasStage canvasRef={laidOut} section={section(false)} />,
  );
  const canvas = container.firstElementChild!;
  const box = container.querySelector(".mbk-canvas-frame-document")!;
  assert.equal(
    container
      .querySelector(".mbk-canvas-frame")
      ?.hasAttribute("data-wheel-pans"),
    false,
  );
  wheel(canvas);
  const before = placed(container);
  pointer(box, "pointerdown", [400, 300], { buttons: 1 });
  pointer(canvas, "pointermove", [440, 330], { buttons: 1, movement: 40 });
  pointer(canvas, "pointerup", [440, 330]);
  assert.notEqual(placed(container), before);
});
