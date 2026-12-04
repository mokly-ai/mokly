import type { CSSProperties } from "react";

import {
  labelBottom,
  placeLabels,
} from "../../components/parts/label_places.js";
import type { ArtboardViewport } from "../../parts/artboards.js";
import type { DepictedView } from "../../parts/depicted_view.js";
import { useDepictedTab } from "../../parts/sketch_links.js";

import type { CanvasFrameSpec } from "./frames.js";
import { instanceLabel } from "./instances.js";
import { drawnFrame, type DrawnSelection } from "./selection.js";

/**
 * A stage whose canvas pans otherwise than by default: `kept` keeps the pan
 * while the panel sheet is closed, as after Close panel, and `none` keeps
 * the canvas at rest under the open sheet.
 */
export type SheetPan = "kept" | "none";

/**
 * The attributes of a stage's view that pans: the view's mark, `kept` where
 * the pan stays with the sheet closed, and the area of the drawn selection
 * that the pan keeps above the sheet. Each edge counts in the frame's own
 * pixels from the frame's top. The selection's box ends at `--cv-pan-box`,
 * and the size tag below it keeps its size at every zoom. The lowest
 * highlight label at the selection's depth ends at `--cv-pan-labels`, 0
 * without one, and scales with the frame. `design-canvas-pan.css` moves the
 * selection's frame by them.
 */
interface SheetPanView {
  "data-cv-sheet-pan": "" | "kept";
  style: CSSProperties & Record<"--cv-pan-box" | "--cv-pan-labels", number>;
}

/**
 * The view whose regions a frame's sketch highlights: a phone frame's mobile
 * view, and the desktop view of a desktop frame or a component document.
 */
function sketchViewport(frame: CanvasFrameSpec): ArtboardViewport {
  return frame.kind === "mobile" ? "mobile" : "desktop";
}

/**
 * The bottom of the lowest highlight label that a frame draws while the
 * shell highlights the view: a label of each region at the view's depth,
 * apart from the selected instance's, whose place the selection's name tag
 * takes. Each label stands at its place above or below its box. A frame
 * without a label gives 0.
 */
function labelsBottom(
  view: DepictedView | undefined,
  frame: CanvasFrameSpec | undefined,
  selected: string | undefined,
): number {
  if (view === undefined || view.highlight !== "on" || frame === undefined)
    return 0;
  const bottoms = placeLabels(view.regions[sketchViewport(frame)]).flatMap(
    (label) => {
      const bottom = labelBottom(label);
      return label.region.label === selected || bottom === undefined
        ? []
        : [bottom];
    },
  );
  return Math.max(0, ...bottoms);
}

/**
 * The bottom edges of a drawn selection's marks that scale with its frame:
 * the selection's box, and the highlight labels at its depth. A selected
 * frame's labels stand inside the frame, which clips them, so its box holds
 * them.
 */
function panArea(
  selection: DrawnSelection,
  frames: readonly CanvasFrameSpec[],
  view: DepictedView | undefined,
): { box: number; labels: number } {
  if ("frame" in selection) return { box: selection.frame.height, labels: 0 };
  const frame = frames.find(({ id }) => id === drawnFrame(selection));
  const { box } =
    "instance" in selection ? selection.instance : selection.element;
  const selected =
    "instance" in selection ? instanceLabel(selection.instance) : undefined;
  return {
    box: box.y + box.height,
    labels: labelsBottom(view, frame, selected),
  };
}

/**
 * The pan of a stage's canvas above the panel sheet, on a phone: the
 * attributes of the stage's view, with the area of the drawn selection, on
 * the Browse tab and on Inspect, or none. By default the stylesheet pans the
 * selection while the panel sheet is open, at either height. One rule moves
 * every kind of selection, an instance, an element, or a whole frame, so no
 * artboard places its own. The area holds the selection's box, its tags,
 * and the highlight labels at its depth on its frame. The Changes tab, a
 * stage without a drawn selection, and a stage that keeps its canvas at rest
 * take no pan.
 */
export function useSheetPan(
  selection: DrawnSelection | undefined,
  frames: readonly CanvasFrameSpec[],
  view: DepictedView | undefined,
  pan: SheetPan | undefined,
): SheetPanView | Record<string, never> {
  const tab = useDepictedTab();
  if (selection === undefined || pan === "none") return {};
  if (tab !== "browse" && tab !== "inspect") return {};
  const area = panArea(selection, frames, view);
  return {
    "data-cv-sheet-pan": pan === "kept" ? "kept" : "",
    style: { "--cv-pan-box": area.box, "--cv-pan-labels": area.labels },
  };
}
