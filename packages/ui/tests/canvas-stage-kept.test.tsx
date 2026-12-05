import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, render } from "@testing-library/react";
import { createRef } from "react";

import {
  CanvasStage,
  type CanvasKeptView,
  type CanvasStageHandle,
  type CanvasStageSection,
} from "../src/canvas-stage/canvas-stage.js";

import { SECTION, laidOut, placed, zoomText } from "./canvas-stage-fixture.js";

/** Another screen with the same frames, as a link in a frame opens it. */
const NEXT: CanvasStageSection = {
  ...SECTION,
  path: "example/screens/details",
  title: "Details",
};

/** A screen with the Mobile frames alone, whose tracks differ. */
const MOBILE: CanvasStageSection = {
  ...SECTION,
  frames: SECTION.frames
    .filter((frame) => frame.key.startsWith("mobile"))
    .map((frame) => ({ ...frame, column: 0 })),
};

/** A stage that hears each view and offers the latest as the kept view. */
function stage(
  section: CanvasStageSection,
  fitKey: string,
  kept: { current?: CanvasKeptView },
  handle = createRef<CanvasStageHandle>(),
) {
  return (
    <CanvasStage
      canvasRef={laidOut}
      fitKey={fitKey}
      keptView={() => kept.current}
      onViewChange={(view, extent) => {
        kept.current = { extent, view };
      }}
      ref={handle}
      section={section}
    />
  );
}

test("a section of the same tracks keeps the view that the reader left, and other tracks fit", () => {
  const kept: { current?: CanvasKeptView } = {};
  const handle = createRef<CanvasStageHandle>();
  const { container, rerender } = render(
    stage(SECTION, "welcome", kept, handle),
  );
  assert.equal(zoomText(), "38%");
  act(() => handle.current?.zoomTo(1));
  act(() => handle.current?.panBy(-40, 25));
  const moved = placed(container);
  rerender(stage(NEXT, "details", kept, handle));
  assert.equal(zoomText(), "100%");
  assert.equal(placed(container), moved);
  assert.equal(kept.current?.view.fitted, false);
  rerender(stage(MOBILE, "mobile", kept, handle));
  assert.equal(kept.current?.view.fitted, true);
  assert.notEqual(zoomText(), "100%");
});

test("a new canvas keeps the view that the reader left on the canvas before it", () => {
  const kept: { current?: CanvasKeptView } = {};
  const handle = createRef<CanvasStageHandle>();
  const first = render(stage(SECTION, "welcome", kept, handle));
  act(() => handle.current?.zoomTo(0.5));
  const moved = placed(first.container);
  first.unmount();
  // The new canvas hears of no view before its stage is measured.
  const next = render(stage(NEXT, "details", kept));
  assert.equal(zoomText(), "50%");
  assert.equal(placed(next.container), moved);
});

test("a kept view that Fit placed fits the next section", () => {
  const kept: { current?: CanvasKeptView } = {};
  const { container, rerender } = render(stage(SECTION, "welcome", kept));
  const fitted = placed(container);
  rerender(stage(MOBILE, "mobile", kept));
  rerender(stage(NEXT, "details", kept));
  assert.equal(zoomText(), "38%");
  assert.equal(placed(container), fitted);
});
