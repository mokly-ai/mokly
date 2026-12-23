/**
 * The commands of a canvas's handle over the view's one change function:
 * Fit, the zoom steps, a zoom to a level, a pan, and the zooms about a point
 * and to a box of the page.
 */

import type { RefObject } from "react";

import { zoomToBox } from "./canvas-view-box.js";
import type {
  CanvasViewChange,
  CanvasViewHandle,
} from "./canvas-view-command.js";
import {
  fitView,
  panView,
  stageCentre,
  stepZoom,
  zoomAbout,
  type FitAlign,
} from "./canvas-view.js";

/**
 * The handle's zooms about a point and to a box of the page, which a host
 * gives in CSS pixels from the viewport's top left, such as for a pinch that
 * a frame's document forwards, where the canvas's own gestures cannot reach,
 * or for the drawn selection. The stage box's parent is the canvas, whose box
 * places them on it.
 */
export function pageZooms(
  change: (next: CanvasViewChange) => void,
  box: RefObject<HTMLDivElement | null>,
): Pick<CanvasViewHandle, "zoomAt" | "zoomToBox"> {
  const origin = () => box.current?.parentElement?.getBoundingClientRect();
  return {
    zoomAt: (factor, clientX, clientY) => {
      const bounds = origin();
      if (!bounds) return;
      const point = { x: clientX - bounds.left, y: clientY - bounds.top };
      change((view, extent) =>
        zoomAbout(view, extent, view.zoom * factor, point),
      );
    },
    zoomToBox: ({ height, left, top, width }) => {
      const bounds = origin();
      if (!bounds) return;
      const shown = {
        height,
        left: left - bounds.left,
        top: top - bounds.top,
        width,
      };
      change((view, extent, stage) => zoomToBox(view, extent, stage, shown));
    },
  };
}

/**
 * The handle's commands over one change function, with Fit's placement of
 * the shown section, less its point zoom.
 */
export function viewCommands(
  change: (next: CanvasViewChange, source?: "layout" | "reader") => void,
  align: () => FitAlign,
): Omit<CanvasViewHandle, "zoomAt" | "zoomToBox" | "applyHostView"> {
  const zoomTo = (zoom: number) =>
    change((view, extent, stage) =>
      zoomAbout(view, extent, zoom, stageCentre(stage)),
    );
  const zoomBy = (factor: number) =>
    change((view, extent, stage) =>
      zoomAbout(view, extent, view.zoom * factor, stageCentre(stage)),
    );
  const fit = () => {
    const alignment = align();
    change((_view, extent, stage) => fitView(extent, stage, alignment));
  };
  const zoomIn = () =>
    change((view, extent, stage) => stepZoom(view, extent, stage, "in"));
  const zoomOut = () =>
    change((view, extent, stage) => stepZoom(view, extent, stage, "out"));
  return {
    fit,
    // A host's move is no input of the reader, so its report is not the
    // reader's and it leaves the host's pending moves.
    panBy: (dx, dy, by = "reader") =>
      change(
        (view) => panView(view, dx, dy, by),
        by === "host" ? "layout" : "reader",
      ),
    run: (command) => {
      if (command === "fit") fit();
      else if (command === "actual-size") zoomTo(1);
      else if (command === "zoom-in") zoomIn();
      else zoomOut();
    },
    zoomBy,
    zoomIn,
    zoomOut,
    zoomTo,
  };
}
