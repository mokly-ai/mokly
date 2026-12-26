/** The end of a public inspection when one of its frames leaves. */

import { useLayoutEffect } from "react";
import type { MutableRefObject } from "react";

import type { ShellFrameRegistry } from "../shell/frame_registry.js";

import type { ViewerInspectionGeometryOwnership } from "./inspection_geometry_ownership.js";
import type { ViewerInspectionPresentation } from "./inspection_layer.js";
import type { Picking } from "./picking.js";

interface DepartedFramesInput {
  geometry: ViewerInspectionGeometryOwnership;
  picking: Picking;
  presentation: MutableRefObject<ViewerInspectionPresentation | undefined>;
  publish(presentation: undefined): void;
  registry: ShellFrameRegistry | undefined;
}

/**
 * When a frame of an instance pick leaves the registry, end the pick once
 * with `navigation`. When a frame of an instance highlight leaves, clear the
 * highlight in every frame, and release only its own claim, so that a newer
 * owner and a host call that still waits go on. The restore of a usage update
 * ends the inspection of a frame that the update replaces. An element pick
 * and an element highlight find a frame that left themselves.
 */
export function useDepartedFrames({
  geometry,
  picking,
  presentation,
  publish,
  registry,
}: DepartedFramesInput): void {
  useLayoutEffect(() => {
    if (!registry) return;
    let subscribed = true;
    let known = registry.values();
    const unsubscribe = registry.subscribe(() => {
      const sessions = registry.values();
      const departed = known.some(
        (session) =>
          !sessions.includes(session) &&
          !session.replacing &&
          geometry.owns(session),
      );
      known = sessions;
      const shown = presentation.current;
      if (!departed || !shown || shown.kind === "elements") return;
      // A change of the source also removes the frames, and it ends a pick
      // with its own reason in this run.
      queueMicrotask(() => {
        if (!subscribed || presentation.current !== shown) return;
        if (shown.kind === "pick") return picking.end({ reason: "navigation" });
        const { claim } = geometry;
        geometry.clear();
        publish(undefined);
        if (claim) registry.inspection.release(claim);
      });
    });
    return () => {
      subscribed = false;
      unsubscribe();
    };
  }, [geometry, picking, presentation, publish, registry]);
}
