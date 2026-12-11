/** The new match of an element highlight after a list of its frames' layers. */

import { useCallback, useRef } from "react";
import type { MutableRefObject } from "react";

import { publishElementHighlight } from "../shell/frame_element_inspection.js";
import type { ShellInspectionController } from "../shell/frame_inspection_controller.js";
import type { ShellFrameRegistry } from "../shell/frame_registry.js";

import type { ViewerInspectionPresentation } from "./inspection_layer.js";

type ShownElements = Extract<
  ViewerInspectionPresentation,
  { kind: "elements" }
>;

interface ElementRematchInput {
  active: MutableRefObject<boolean>;
  /** Clear the element highlight, unless a host call is about to replace it. */
  clearElementHighlight(): void;
  inspection: ShellInspectionController | undefined;
  presentation: MutableRefObject<ViewerInspectionPresentation | undefined>;
  publish(presentation: ViewerInspectionPresentation): void;
  registry: ShellFrameRegistry | undefined;
}

/**
 * Bring the shown element highlight to the latest list of each frame through
 * the publication step. Only the frames that match again change, and their
 * shared element measurements empty, so the highlight draws its own boxes
 * until it reads them again. The other frames keep their matches and their
 * measurements. A highlight whose frames all stayed current stays as it is.
 */
export function refreshElementHighlight(
  registry: ShellFrameRegistry,
  inspection: ShellInspectionController,
  shown: ShownElements,
  current: () => boolean,
  publish: (presentation: ViewerInspectionPresentation) => void,
): Promise<void> {
  return publishElementHighlight(
    registry,
    inspection.visibleSessions(),
    shown.elements,
    shown.frames,
    current,
    (frames) => {
      if (frames === shown.frames) return;
      registry.elementGeometry.supersede(
        frames.flatMap((frame) =>
          shown.frames.includes(frame) ? [] : [frame.session],
        ),
      );
      publish({ ...shown, frames });
    },
  );
}

/**
 * Match the descriptions of the shown element highlight again, as the viewer
 * matches after each list. The highlight follows the new match, and it
 * clears when a description matches no element. A later call, a new
 * presentation, or an unmount drops the result of an earlier call.
 */
export function useElementHighlightRematch({
  active,
  clearElementHighlight,
  inspection,
  presentation,
  publish,
  registry,
}: ElementRematchInput): () => void {
  const latest = useRef(0);
  return useCallback(() => {
    const shown = presentation.current;
    if (shown?.kind !== "elements" || !registry || !inspection) return;
    const request = ++latest.current;
    const current = () =>
      active.current &&
      latest.current === request &&
      presentation.current === shown;
    void refreshElementHighlight(
      registry,
      inspection,
      shown,
      current,
      publish,
    ).catch(() => {
      if (current()) clearElementHighlight();
    });
  }, [
    active,
    clearElementHighlight,
    inspection,
    presentation,
    publish,
    registry,
  ]);
}
