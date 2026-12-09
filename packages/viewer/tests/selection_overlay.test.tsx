/**
 * The hover outline over a frame, which a workspace's canvas and a use case's
 * canvas draw: the part of its target's box that stands on the frame, and
 * only on the frame that it names.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { isValidElement } from "react";

import type { Box } from "@mokly/frame";
import { CanvasHoverOutline } from "@mokly/ui/canvas-selection";

import { hoverOverlay } from "../src/shell/selection_overlay.js";

import { canvasPlans } from "./canvas_frame_fixture.js";

test("the hover outline takes the part of its box that stands on its frame, and draws nothing off the frame or over another frame", () => {
  const [plan] = canvasPlans("components/action");
  assert.ok(plan);
  const size = { width: 320, height: 240 };
  const outline = (box: Box, frame = plan.key) =>
    hoverOverlay({
      hover: { frame, kind: "element", name: "div.toolbar", box },
      plan,
      size,
    });
  // The box crosses the frame's left and bottom edges.
  const drawn = outline({ x: -10, y: 200, width: 50, height: 100 });
  assert.ok(isValidElement(drawn));
  assert.equal(drawn.type, CanvasHoverOutline);
  assert.deepEqual(drawn.props, {
    box: { x: 0, y: 200, width: 40, height: 40 },
    kind: "element",
    name: "div.toolbar",
  });
  assert.equal(outline({ x: 320, y: 0, width: 10, height: 10 }), undefined);
  assert.equal(
    outline({ x: 10, y: 10, width: 10, height: 10 }, `${plan.key}:other`),
    undefined,
  );
});
