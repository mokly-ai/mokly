import { useCallback, type MutableRefObject } from "react";
import { flushSync } from "react-dom";

import type { MoklyViewerHandle } from "../host/types.js";
import { measureElementHighlight } from "../shell/frame_element_inspection.js";
import { NEXT_LIST_LIMIT } from "../shell/frame_element_latest.js";
import { matchesFrameElement } from "../shell/frame_element_targets.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "../shell/frame_registry.js";
import { InspectionWork } from "../shell/inspection_work.js";

import { turnOffFrameHighlights } from "./host_bridge_element_pick.js";
import type { ViewerInspectionGeometryOwnership } from "./inspection_geometry_ownership.js";
import type { ViewerInspectionPresentation } from "./inspection_layer.js";
import type { Picking } from "./picking.js";

interface ElementHighlightInput {
  cancellation: MutableRefObject<AbortController | undefined>;
  geometry: ViewerInspectionGeometryOwnership;
  highlightInstances: MoklyViewerHandle["highlightInstances"];
  operation: MutableRefObject<number>;
  pendingOperation: MutableRefObject<number>;
  pendingSessions: MutableRefObject<ReadonlySet<ShellFrameSession> | undefined>;
  picking: Picking;
  publish(presentation: ViewerInspectionPresentation): void;
  registry: ShellFrameRegistry | undefined;
  report(error: unknown): Error;
  visibleCurrentSessions(): readonly ShellFrameSession[];
}

/** Measure every reference before moving ownership of the highlight. */
export function useHostBridgeElementHighlight({
  cancellation,
  geometry,
  highlightInstances,
  operation,
  pendingOperation,
  pendingSessions,
  picking,
  publish,
  registry,
  report,
  visibleCurrentSessions,
}: ElementHighlightInput): MoklyViewerHandle["highlightElements"] {
  return useCallback(
    async (elements) => {
      if (!elements.length) return highlightInstances([]);
      if (!registry) throw new Error("The viewer is not ready.");
      const request = ++operation.current;
      cancellation.current?.abort();
      const controller = new AbortController();
      cancellation.current = controller;
      const work = new InspectionWork(
        controller.signal,
        () => operation.current === request,
      );
      pendingOperation.current = request;
      const references = elements.map((element) => ({ ...element }));
      const scope = visibleCurrentSessions();
      const pending = new Set(
        scope.filter((session) =>
          references.some((ref) => matchesFrameElement(session, ref)),
        ),
      );
      pendingSessions.current = pending;
      try {
        // The host waits for this call, so a frame that answered
        // `missing-instance` gets a limited wait for its next list.
        const frames = await work.run(() =>
          measureElementHighlight(
            registry,
            scope,
            references,
            work.current,
            NEXT_LIST_LIMIT,
          ),
        );
        picking.end({ reason: "cancelled" });
        work.check();
        const inspection = registry.inspection;
        const claim = inspection.claim("highlight");
        await inspection.run(claim, async () => {
          await registry.elements.waitForPickStop();
          work.check();
          if (inspection.current(claim)) await turnOffFrameHighlights(registry);
        });
        work.check();
        const sessions = frames.map(({ session }) => session);
        registry.elementGeometry.supersede(sessions);
        geometry.begin(sessions);
        flushSync(() =>
          publish({ kind: "elements", elements: references, frames }),
        );
      } catch (error) {
        throw report(error);
      } finally {
        if (pendingOperation.current === request) pendingOperation.current = 0;
        if (pendingSessions.current === pending)
          pendingSessions.current = undefined;
        if (cancellation.current === controller)
          cancellation.current = undefined;
      }
    },
    [
      cancellation,
      geometry,
      highlightInstances,
      operation,
      pendingOperation,
      pendingSessions,
      picking,
      publish,
      registry,
      report,
      visibleCurrentSessions,
    ],
  );
}
