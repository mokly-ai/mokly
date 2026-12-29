import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, render, screen } from "@testing-library/react";
import { createRef } from "react";

import {
  CanvasStage,
  type CanvasKeptView,
  type CanvasStageHandle,
  type CanvasStageSection,
} from "../src/canvas-stage/canvas-stage.js";

import { laidOut, placed } from "./canvas-stage-fixture.js";
import { assertSameElement } from "./dom-assertions.js";

const DOCUMENT: CanvasStageSection = {
  frames: [{ key: "reading", column: 0, row: 0, node: <i /> }],
  kind: "document",
  path: "example/guide",
  title: "Guide",
};

/** 804 wide on the 860px stage at x 260, and as tall as Fit's margins allow. */
const FITTED = "translate(288px, 16px)";

function wheel(init: WheelEventInit & { ctrlKey?: boolean }): WheelEvent {
  const event = new WheelEvent("wheel", {
    bubbles: true,
    cancelable: true,
    ...init,
  });
  if (init.ctrlKey) Object.defineProperty(event, "ctrlKey", { value: true });
  return event;
}

test("a fixed canvas has no zoom pill, and gives each vertical wheel distance to its host in pixels", () => {
  const scrolls: number[] = [];
  const { container } = render(
    <CanvasStage
      canvasRef={laidOut}
      fixed
      onScroll={(deltaY) => scrolls.push(deltaY)}
      section={DOCUMENT}
    />,
  );
  assertSameElement(screen.queryByRole("group", { name: "Zoom" }), null);
  assert.equal(placed(container), FITTED);
  const canvas = container.firstElementChild!;
  const inputs = [
    wheel({ deltaX: 30, deltaY: 120 }),
    wheel({ deltaMode: 1, deltaY: -2 }),
    wheel({ deltaX: 40 }),
    wheel({ ctrlKey: true, deltaY: -100 }),
  ];
  act(() => inputs.forEach((input) => canvas.dispatchEvent(input)));
  // Lines count 16px. A horizontal wheel and a zoom scroll nothing.
  assert.deepEqual(scrolls, [120, -32]);
  // The page neither scrolls nor zooms for any of them.
  assert.deepEqual(
    inputs.map((input) => input.defaultPrevented),
    [true, true, true, true],
  );
  assert.equal(placed(container), FITTED);
});

test("a fixed canvas keeps its place through a drag, its handle, and a kept view", () => {
  const handle = createRef<CanvasStageHandle>();
  const left: CanvasKeptView = {
    extent: {
      columns: [{ fixed: 22 }, { scaled: 760 }, { fixed: 22 }],
      rows: [{ fixed: 64 }, { scaled: 686 }, { fixed: 22 }],
    },
    view: { placedBy: "reader", x: 5, y: 6, zoom: 2 },
  };
  const { container } = render(
    <CanvasStage
      canvasRef={laidOut}
      fixed
      keptView={() => left}
      ref={handle}
      section={DOCUMENT}
    />,
  );
  assert.equal(placed(container), FITTED);
  const canvas = container.firstElementChild!;
  const pointer = (type: string, clientY: number) =>
    canvas.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        button: 0,
        clientX: 100,
        clientY,
        pointerId: 1,
        pointerType: "mouse",
      }),
    );
  act(() => {
    pointer("pointerdown", 100);
    pointer("pointermove", 180);
    pointer("pointerup", 180);
  });
  assert.equal(placed(container), FITTED);
  for (const move of [
    () => handle.current?.zoomIn(),
    () => handle.current?.run("actual-size"),
    () => handle.current?.zoomAt(2, 300, 300),
    () => handle.current?.panBy(10, 20),
    () => handle.current?.panBy(10, 20, "host"),
    () => handle.current?.applyHostView?.((view) => ({ ...view, x: 0 })),
  ]) {
    act(move);
    assert.equal(placed(container), FITTED);
  }
});

test("a canvas that turns fixed leaves the reader's view for Fit's", () => {
  const handle = createRef<CanvasStageHandle>();
  const stage = (fixed: boolean) => (
    <CanvasStage
      canvasRef={laidOut}
      fixed={fixed}
      fitKey="guide"
      ref={handle}
      section={DOCUMENT}
    />
  );
  const { container, rerender } = render(stage(false));
  act(() => handle.current?.zoomTo(2));
  assert.notEqual(placed(container), FITTED);
  rerender(stage(true));
  assert.equal(placed(container), FITTED);
});

test("the canvas marks a compact section, whose fixed stage keeps to the canvas", () => {
  for (const compact of [true, false]) {
    const { container, unmount } = render(
      <CanvasStage
        canvasRef={laidOut}
        fixed
        section={{ ...DOCUMENT, compact }}
      />,
    );
    const canvas = container.firstElementChild!;
    assert.equal(canvas.hasAttribute("data-canvas-compact"), compact);
    unmount();
  }
});
