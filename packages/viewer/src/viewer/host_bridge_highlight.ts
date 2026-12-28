/** Highlight activation over the shared inspection controller. */

import type { MutableRefObject } from "react";
import { useCallback } from "react";
import { flushSync } from "react-dom";

import type { viewerFailures } from "../host/failures.js";
import type { InstanceRef, MoklyViewerHandle, PickEnd } from "../host/types.js";
import type { ShellInspectionController } from "../shell/frame_inspection_controller.js";
import type { ShellInspectionClaim } from "../shell/frame_inspection_types.js";
import { matchesFrameInstance } from "../shell/frame_instances.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "../shell/frame_registry.js";
import { ObsoleteInspection } from "../shell/inspection_work.js";

import type { ViewerInspectionGeometryOwnership } from "./inspection_geometry_ownership.js";
import type { ViewerInspectionPresentation } from "./inspection_layer.js";
import type { Picking } from "./picking.js";

interface HighlightInput {
  cancellation: MutableRefObject<AbortController | undefined>;
  clearInspection(reason?: PickEnd): void;
  geometry: ViewerInspectionGeometryOwnership;
  inspection: ShellInspectionController | undefined;
  operation: MutableRefObject<number>;
  pendingOperation: MutableRefObject<number>;
  pendingSessions: MutableRefObject<ReadonlySet<ShellFrameSession> | undefined>;
  picking: Picking;
  presentation: MutableRefObject<ViewerInspectionPresentation | undefined>;
  publishPresentation(
    presentation: ViewerInspectionPresentation | undefined,
  ): void;
  registry: ShellFrameRegistry | undefined;
  report: ReturnType<typeof viewerFailures>;
}

/** Keep one highlight request, its geometry and its error ownership together. */
export function useHostBridgeHighlight({
  cancellation,
  clearInspection,
  geometry,
  inspection,
  operation,
  pendingOperation,
  pendingSessions,
  picking,
  presentation,
  publishPresentation,
  registry,
  report,
}: HighlightInput): MoklyViewerHandle["highlightInstances"] {
  return useCallback(
    async (
      instances: Parameters<MoklyViewerHandle["highlightInstances"]>[0],
    ) => {
      if (!inspection) throw new Error("The viewer is not ready.");
      cancellation.current?.abort();
      const controller = new AbortController();
      cancellation.current = controller;
      const { signal } = controller;
      const request = ++operation.current;
      pendingOperation.current = request;
      const pending = new Set(viewerInstanceSessions(inspection, instances));
      pendingSessions.current = pending;
      const newest = inspection.newest();
      let taken: ShellInspectionClaim | undefined;
      try {
        const presenting = inspection.highlightInstances(instances, undefined, {
          signal,
        });
        const { active } = inspection.getSnapshot();
        if (active && active.id > newest) taken = active;
        if (!instances.length) {
          // A clear takes the claim away from a pick as another owner does,
          // so it ends a pick of either target once with cancelled. The
          // clear stays handled when the host's `onPickEnd` throws.
          void presenting.catch(() => undefined);
          picking.end({ reason: "cancelled" });
          // A restore of the highlight ends here, before it can clear again.
          geometry.setAside(presentation.current);
          publishPresentation(undefined);
        }
        const activation = await presenting;
        if (operation.current !== request) throw new ObsoleteInspection();
        if (activation) geometry.begin(activation.sessions, activation.claim);
        else geometry.clear();
        flushSync(() =>
          publishPresentation(
            instances.length
              ? {
                  kind: "instances",
                  instances: instances.map((instance) => ({ ...instance })),
                }
              : undefined,
          ),
        );
        if (activation)
          await inspection.run(
            activation.claim,
            () =>
              registry?.geometry.refresh(activation.sessions) ??
              Promise.resolve(),
          );
        if (operation.current !== request) throw new ObsoleteInspection();
      } catch (error) {
        if (operation.current === request) {
          // Another owner never lost the inspection, got it back, or took it.
          const { active } = inspection.getSnapshot();
          if (!active || active.id === taken?.id) clearInspection();
          else geometry.giveBack(publishPresentation);
        }
        throw report(error, "frame");
      } finally {
        if (pendingOperation.current === request) pendingOperation.current = 0;
        if (pendingSessions.current === pending)
          pendingSessions.current = undefined;
        if (cancellation.current === controller)
          cancellation.current = undefined;
      }
    },
    [
      clearInspection,
      geometry,
      inspection,
      picking,
      presentation,
      publishPresentation,
      registry,
      report,
    ],
  );
}

/** Identify mounted sessions addressed by a pending exact highlight request. */
function viewerInstanceSessions(
  inspection: ShellInspectionController,
  instances: readonly InstanceRef[],
): readonly ShellFrameSession[] {
  return inspection
    .visibleSessions()
    .filter((session) =>
      instances.some((instance) => matchesFrameInstance(session, instance)),
    );
}
