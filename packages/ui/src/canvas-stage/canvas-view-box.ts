/**
 * Zoom to a box of the drawn section, such as the selected frame or element:
 * the box fills the stage as Fit fills it with the section, at any zoom
 * within the canvas's limits.
 */

import {
  clampZoom,
  drawnPosition,
  FIT_MARGIN,
  stageCentre,
  trackOffset,
  type CanvasExtent,
  type CanvasRect,
  type CanvasView,
} from "./canvas-view.js";

/**
 * The view that zooms to a box of the drawn section, in the canvas's own
 * coordinates: the largest zoom between 8% and 400% at which the box fits
 * the stage less Fit's margins, with the box centred on the stage. The box
 * stands on a frame, so its size scales with the zoom, and the section's
 * fixed lengths before it, such as its head and the gaps, keep theirs. The
 * view becomes the reader's. An empty box keeps the view.
 */
export function zoomToBox(
  view: CanvasView,
  extent: CanvasExtent,
  stage: CanvasRect,
  box: CanvasRect,
): CanvasView {
  if (!(box.width > 0 && box.height > 0)) return view;
  const width = box.width / view.zoom;
  const height = box.height / view.zoom;
  const zoom = clampZoom(
    Math.min(
      (stage.width - 2 * FIT_MARGIN) / width,
      (stage.height - 2 * FIT_MARGIN) / height,
    ),
  );
  const drawn = drawnPosition(view);
  const left = trackOffset(extent.columns, view.zoom, box.left - drawn.x);
  const top = trackOffset(extent.rows, view.zoom, box.top - drawn.y);
  const centre = stageCentre(stage);
  return {
    placedBy: "reader",
    x: centre.x - left.fixed - (left.nominal + width / 2) * zoom,
    y: centre.y - top.fixed - (top.nominal + height / 2) * zoom,
    zoom,
  };
}
