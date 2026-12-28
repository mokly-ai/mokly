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
 * while the panel sheet is closed, as after Close panel.
 */
export type SheetPan = "kept";

/**
 * The name tag of an instance or an element stands 6px above its box and
 * is 20px high, as `selection.css` draws it.
 */
const NAME_TAG_ABOVE = 26;

/**
 * A selected frame's label stands 7px above the frame and is 12px high, as
 * `canvas-frame.css` and the compact form draw it.
 */
const FRAME_LABEL_ABOVE = 19;

/**
 * The size tag stands 8px below the box and is 20px high, as `selection.css`
 * draws it.
 */
const SIZE_TAG_BELOW = 28;

/**
 * The extent of a drawn selection's marks from its frame's top. The box and
 * the highlight labels count in the frame's own pixels and scale with it.
 * The tags above and below the box count in pixels that keep their size at
 * every zoom. The box's top and the tag above it give the top of the
 * selection's own tag, its name tag or a selected frame's label. All the
 * marks count for the fit, and that tag's top alone places marks that do
 * not fit.
 */
interface PanArea {
  boxTop: number;
  boxBottom: number;
  tagAbove: number;
  tagBelow: number;
  labelsTop: number;
  labelsBottom: number;
}

/**
 * The attributes of a stage's view that pans: the view's mark, `kept` where
 * the pan stays with the sheet closed, and the extent of the drawn
 * selection's marks, which `design-canvas-pan.css` reads.
 */
interface SheetPanView {
  "data-cv-sheet-pan": "" | "kept";
  style: CSSProperties & Record<`--cv-pan-${string}`, number>;
}

/**
 * The view whose regions a frame's sketch highlights: a phone frame's mobile
 * view, and the desktop view of a desktop frame or a component document.
 */
function sketchViewport(frame: CanvasFrameSpec): ArtboardViewport {
  return frame.kind === "mobile" ? "mobile" : "desktop";
}

/**
 * The top of the highest and the bottom of the lowest highlight label that a
 * frame draws while the shell highlights the view: a label of each region
 * at the view's depth, apart from the selected instance's, whose place the
 * selection's name tag takes. Each label stands at its place above or below
 * its box. A frame without a label gives none.
 */
function labelsExtent(
  view: DepictedView | undefined,
  frame: CanvasFrameSpec | undefined,
  selected: string | undefined,
): { top: number; bottom: number } | undefined {
  if (view === undefined || view.highlight !== "on" || frame === undefined)
    return undefined;
  const placed = placeLabels(view.regions[sketchViewport(frame)]).flatMap(
    (label) => {
      const bottom = labelBottom(label);
      return label.region.label === selected ||
        typeof label.top !== "number" ||
        bottom === undefined
        ? []
        : [{ top: label.top, bottom }];
    },
  );
  if (placed.length === 0) return undefined;
  return {
    top: Math.min(...placed.map(({ top }) => top)),
    bottom: Math.max(...placed.map(({ bottom }) => bottom)),
  };
}

/**
 * The extent of a drawn selection's marks: its box, the tag above the box,
 * the size tag below it, and the highlight labels at its depth. A selected
 * frame's label is its name tag, and its highlight labels stand inside the
 * frame, which clips them, so its box holds them. Without a label, the
 * labels take the box's edges.
 */
function panArea(
  selection: DrawnSelection,
  frames: readonly CanvasFrameSpec[],
  view: DepictedView | undefined,
): PanArea {
  if ("frame" in selection) {
    const { height } = selection.frame;
    return {
      boxTop: 0,
      boxBottom: height,
      tagAbove: FRAME_LABEL_ABOVE,
      tagBelow: SIZE_TAG_BELOW,
      labelsTop: 0,
      labelsBottom: height,
    };
  }
  const frame = frames.find(({ id }) => id === drawnFrame(selection));
  const { box } =
    "instance" in selection ? selection.instance : selection.element;
  const selected =
    "instance" in selection ? instanceLabel(selection.instance) : undefined;
  const labels = labelsExtent(view, frame, selected);
  return {
    boxTop: box.y,
    boxBottom: box.y + box.height,
    tagAbove: NAME_TAG_ABOVE,
    tagBelow: SIZE_TAG_BELOW,
    labelsTop: labels?.top ?? box.y,
    labelsBottom: labels?.bottom ?? box.y + box.height,
  };
}

/**
 * The pan of a stage's canvas above the panel sheet, on a phone: the
 * attributes of the stage's view, with the extent of the drawn selection's
 * marks, on the Browse tab and on Inspect, or none. By default the
 * stylesheet pans the selection while the panel sheet is open, at either
 * height: marks that fit above the sheet by the least distance, and marks
 * that do not fit until the top of the selection's own tag meets the bottom
 * of the entry bar. One rule moves every kind of selection, an instance, an
 * element, or a whole frame, so no artboard places its own. A comparison
 * draws no selection, and a stage without a drawn selection takes no pan.
 */
export function useSheetPan(
  selection: DrawnSelection | undefined,
  frames: readonly CanvasFrameSpec[],
  view: DepictedView | undefined,
  pan: SheetPan | undefined,
): SheetPanView | Record<string, never> {
  const tab = useDepictedTab();
  if (selection === undefined) return {};
  if (tab !== "browse" && tab !== "inspect") return {};
  const area = panArea(selection, frames, view);
  return {
    "data-cv-sheet-pan": pan ?? "",
    style: {
      "--cv-pan-box-top": area.boxTop,
      "--cv-pan-box-bottom": area.boxBottom,
      "--cv-pan-tag-above": area.tagAbove,
      "--cv-pan-tag-below": area.tagBelow,
      "--cv-pan-labels-top": area.labelsTop,
      "--cv-pan-labels-bottom": area.labelsBottom,
    },
  };
}
