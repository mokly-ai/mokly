/**
 * The layout of a fixed document: its one reading frame at 100% at every
 * stage size, with the margins around the section and the section's padding.
 * On a small stage the margins and the padding give way before the frame
 * does, so the document's text wraps and never shrinks.
 */

import {
  FIT_MARGIN,
  type CanvasRect,
  type CanvasView,
  type FitAlign,
} from "../canvas-stage/canvas-view.js";

import {
  READING_MAX_WIDTH,
  READING_MIN,
  sectionSpacing,
  type CanvasPadding,
  type CanvasSize,
} from "./section-layout.js";

/**
 * How far the stage of the wide layout reaches past the canvas at its top and
 * its bottom, as `canvas-stage.css` places it. The margin keeps this length,
 * so the section stays inside the canvas.
 */
const STAGE_REACH = 8;

/** The lengths of a fixed document's section on one stage. */
export interface FixedLayout {
  /** The room between the section and each edge of the stage. */
  margin: { x: number; y: number };
  padding: CanvasPadding;
  reading: CanvasSize;
}

/**
 * The part of the spacing that an axis keeps, from 0 to 1. The spacing is
 * whole while the frame keeps its smallest comfortable length, and below
 * that the frame takes its room.
 */
function kept(room: number, spacing: number, least: number): number {
  return Math.min(1, Math.max(0, (room - least) / spacing));
}

/**
 * The layout of a fixed document on a stage. The top padding keeps its
 * length, because the section's head and the frame's label stand in it.
 */
export function fixedLayout(stage: CanvasSize, compact = false): FixedLayout {
  const { padding } = sectionSpacing("document", compact);
  const reach = compact ? 0 : STAGE_REACH;
  const across = kept(
    stage.width,
    2 * FIT_MARGIN + padding.left + padding.right,
    READING_MIN.width,
  );
  const down = kept(
    stage.height - padding.top - 2 * reach,
    2 * (FIT_MARGIN - reach) + padding.bottom,
    READING_MIN.height,
  );
  const margin = {
    x: Math.floor(FIT_MARGIN * across),
    y: reach + Math.floor((FIT_MARGIN - reach) * down),
  };
  const drawn = {
    bottom: Math.floor(padding.bottom * down),
    left: Math.floor(padding.left * across),
    right: Math.floor(padding.right * across),
    top: padding.top,
  };
  const width = stage.width - 2 * margin.x - drawn.left - drawn.right;
  const height = stage.height - 2 * margin.y - drawn.top - drawn.bottom;
  return {
    margin,
    padding: drawn,
    reading: {
      height: Math.max(1, Math.floor(height)),
      width: Math.min(READING_MAX_WIDTH, Math.max(1, Math.floor(width))),
    },
  };
}

/**
 * Where a fixed document stands: at 100%, centred across the stage, and
 * centred down it or at its top as Fit aligns it.
 */
export function fixedView(
  { margin, padding, reading }: FixedLayout,
  stage: CanvasRect,
  align: FitAlign,
): CanvasView {
  const width = padding.left + reading.width + padding.right;
  const height = padding.top + reading.height + padding.bottom;
  return {
    placedBy: "fit",
    x: stage.left + Math.max(margin.x, (stage.width - width) / 2),
    y:
      stage.top +
      (align === "start"
        ? margin.y
        : Math.max(margin.y, (stage.height - height) / 2)),
    zoom: 1,
  };
}
