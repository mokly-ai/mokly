/** The new match of an element highlight after a list of its frames' layers. */

import { useCallback, useRef } from "react";
import type { MutableRefObject } from "react";

import { measureElementHighlight } from "../shell/frame_element_inspection.js";
import type { ShellInspectionController } from "../shell/frame_inspection_controller.js";
import type { ShellFrameRegistry } from "../shell/frame_registry.js";

import type { ViewerInspectionGeometryOwnership } from "./inspection_geometry_ownership.js";
import type { ViewerInspectionPresentation } from "./inspection_layer.js";

interface ElementRematchInput {
  active: MutableRefObject<boolean>;
  /** Clear the element highlight, unless a host call is about to replace it. */
  clearElementHighlight(): void;
  geometry: ViewerInspectionGeometryOwnership;
  inspection: ShellInspectionController | undefined;
  presentation: MutableRefObject<ViewerInspectionPresentation | undefined>;
  publish(presentation: ViewerInspectionPresentation): void;
  registry: ShellFrameRegistry | undefined;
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
  geometry,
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
    void measureElementHighlight(
      registry,
      inspection.visibleSessions(),
      shown.elements,
      current,
    ).then(
      (frames) => {
        if (!current()) return;
        const sessions = frames.map(({ session }) => session);
        registry.elementGeometry.supersede(sessions);
        geometry.begin(sessions);
        publish({ ...shown, frames });
      },
      () => {
        if (current()) clearElementHighlight();
      },
    );
  }, [
    active,
    clearElementHighlight,
    geometry,
    inspection,
    presentation,
    publish,
    registry,
  ]);
}
