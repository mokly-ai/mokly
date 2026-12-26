import type { CompareModesProps } from "../../library/changes/compare-modes.js";
import type { ArtboardViewport } from "../../parts/artboards.js";
import type { DepictedView } from "../../parts/depicted_view.js";
import { MiniDetails, MiniWelcome } from "../../parts/mini_screens.js";
import { miniView } from "../../parts/mini_views.js";

import {
  compareFrames,
  screenFrames,
  sideBySideFrames,
  type CanvasFrameSpec,
  type FrameVersion,
} from "./frames.js";
import { welcomeFrames } from "./sketches.js";

/** A compare mode of the Changes section. */
export type CompareMode = CompareModesProps["mode"];

/** The frame that Side by side compares. */
export type CompareFrame = NonNullable<CompareModesProps["frame"]>;

/**
 * Welcome's two versions, as today's Changes designs depict them: the
 * version before, and the current version with its new introduction and the
 * reworded heading. A comparison draws its links inert.
 */
function welcomeVersion(viewport: ArtboardViewport, version: FrameVersion) {
  return (
    <MiniWelcome
      compact={viewport === "mobile"}
      inert
      revised={version === "after"}
    />
  );
}

/**
 * Welcome's frames in each compare mode. Current shows the current version
 * on the four frames, as Inspect does, and its links work; Overlay, Difference, and Swipe apply
 * to every frame; Side by side shows each frame's two versions as a pair.
 */
export function welcomeChangesFrames(mode: CompareMode): CanvasFrameSpec[] {
  switch (mode) {
    case "current":
      return welcomeFrames();
    case "side-by-side":
      return sideBySideFrames((viewport, _scheme, version) =>
        welcomeVersion(viewport, version),
      );
    default:
      return compareFrames(
        (viewport, _scheme, version) => welcomeVersion(viewport, version),
        mode,
      );
  }
}

/** A comparison, which the shell does not highlight. */
export const COMPARISON_VIEW: DepictedView = { highlight: "comparison" };

/**
 * Details' four frames: the example's Details in each viewport and scheme.
 * On a Browse artboard of the canonical branch, its links open the
 * artboards of the screens that they name; on Inspect, and on a branch of
 * its own, which draws them inert, they stay inert.
 */
export function detailsFrames({ inert = false }: { inert?: boolean } = {}) {
  return screenFrames((viewport) => (
    <MiniDetails compact={viewport === "mobile"} inert={inert} />
  ));
}

/** Details' depicted view, whose instances the highlight marks. */
export const DETAILS_VIEW = miniView("details");
