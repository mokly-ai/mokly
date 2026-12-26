/** The end of a public inspection whose frame leaves the registry. */

import { useCallback, useLayoutEffect } from "react";
import type { MutableRefObject } from "react";

import type { PickEnd } from "../host/types.js";
import type { ShellFrameRegistry } from "../shell/frame_registry.js";

import type { ViewerInspectionGeometryOwnership } from "./inspection_geometry_ownership.js";
import type { ViewerInspectionPresentation } from "./inspection_layer.js";

type PresentationKind = ViewerInspectionPresentation["kind"];

interface PresentationLossInput {
  clearInspection(reason?: PickEnd): void;
  geometry: ViewerInspectionGeometryOwnership;
  pendingOperation: MutableRefObject<number>;
  presentation: MutableRefObject<ViewerInspectionPresentation | undefined>;
  publish(presentation: undefined): void;
  registry: ShellFrameRegistry | undefined;
}

/**
 * When a frame of a shown instance highlight leaves, clear the highlight in
 * every frame. When a frame of an instance pick leaves, end the pick once
 * with `navigation`, as an element pick ends itself. A frame that a usage
 * update replaces ends nothing here, because the restore of the update
 * handles it. Returns the clear of a shown element highlight, whose layer
 * finds a lost frame itself.
 */
export function usePresentationLoss({
  clearInspection,
  geometry,
  pendingOperation,
  presentation,
  publish,
  registry,
}: PresentationLossInput): () => void {
  const clearHighlight = useCallback(
    (kind: PresentationKind) => {
      if (presentation.current?.kind !== kind) return;
      if (!pendingOperation.current) return clearInspection();
      // A pending call owns the operation, so its result still shows.
      geometry.clear();
      publish(undefined);
    },
    [clearInspection, geometry, pendingOperation, presentation, publish],
  );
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
        if (shown.kind === "pick") clearInspection({ reason: "navigation" });
        else clearHighlight(shown.kind);
      });
    });
    return () => {
      subscribed = false;
      unsubscribe();
    };
  }, [clearHighlight, clearInspection, geometry, presentation, registry]);
  return useCallback(() => clearHighlight("elements"), [clearHighlight]);
}
