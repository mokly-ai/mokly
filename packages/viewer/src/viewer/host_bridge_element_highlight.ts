import { useCallback, type MutableRefObject } from "react";
import { flushSync } from "react-dom";

import { FrameError } from "@mokly/frame/internal";

import type { MoklyViewerHandle } from "../host/types.js";
import {
  measureElementHighlight,
  publishElementHighlight,
  type FrameElementHighlight,
} from "../shell/frame_element_inspection.js";
import { NEXT_LIST_LIMIT } from "../shell/frame_element_latest.js";
import { matchesFrameElement } from "../shell/frame_element_targets.js";
import type { ShellInspectionClaim } from "../shell/frame_inspection_types.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "../shell/frame_registry.js";
import { readElementRef } from "../shell/host_targets.js";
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

/**
 * Measure every reference before moving ownership of the highlight, and
 * publish it through the publication step after the frame modes turn off.
 */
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
      const references = elements.flatMap(
        (element) => readElementRef(element) ?? [],
      );
      const scope = visibleCurrentSessions();
      const pending = new Set(
        scope.filter((session) =>
          references.some((ref) => matchesFrameElement(session, ref)),
        ),
      );
      pendingSessions.current = pending;
      let taken: ShellInspectionClaim | undefined;
      try {
        if (references.length !== elements.length)
          throw new FrameError("missing-instance");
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
        taken = claim;
        await inspection.run(claim, async () => {
          await registry.elements.waitForPickStop();
          work.check();
          if (inspection.current(claim)) await turnOffFrameHighlights(registry);
        });
        // A frame can list its layers again while the modes turn off, so the
        // publication step matches such a frame again before the highlight
        // shows. A call whose highlight showed resolves.
        let shown = false;
        const show = (latest: readonly FrameElementHighlight[]) => {
          const sessions = latest.map(({ session }) => session);
          registry.elementGeometry.supersede(sessions);
          geometry.begin(sessions, claim);
          flushSync(() =>
            publish({ kind: "elements", elements: references, frames: latest }),
          );
          shown = true;
        };
        await work
          .run(() =>
            publishElementHighlight(
              registry,
              scope,
              references,
              frames,
              work.current,
              show,
              NEXT_LIST_LIMIT,
            ),
          )
          .catch((error: unknown) => {
            if (!shown) throw error;
          });
      } catch (error) {
        // A call that took over but never showed owns nothing afterwards.
        if (taken) registry.inspection.release(taken);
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
