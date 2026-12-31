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
import {
  lostElements,
  matchesFrameElement,
} from "../shell/frame_element_targets.js";
import type { ShellInspectionClaim } from "../shell/frame_inspection_types.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "../shell/frame_registry.js";
import { readElementRef } from "../shell/host_targets.js";
import {
  InspectionWork,
  ObsoleteInspection,
} from "../shell/inspection_work.js";

import type { ViewerInspectionGeometryOwnership } from "./inspection_geometry_ownership.js";
import type { ViewerInspectionPresentation } from "./inspection_layer.js";

interface ElementHighlightInput {
  cancellation: MutableRefObject<AbortController | undefined>;
  geometry: ViewerInspectionGeometryOwnership;
  highlightInstances: MoklyViewerHandle["highlightInstances"];
  operation: MutableRefObject<number>;
  pendingOperation: MutableRefObject<number>;
  pendingSessions: MutableRefObject<ReadonlySet<ShellFrameSession> | undefined>;
  publish(presentation: ViewerInspectionPresentation | undefined): void;
  registry: ShellFrameRegistry | undefined;
  report(error: unknown): Error;
  visibleCurrentSessions(): readonly ShellFrameSession[];
}

const OFF = { keys: [], mode: "off" } as const;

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
      /** Whether the call reads the lists of its frames under its claim. */
      let reads = false;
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
        work.check();
        const inspection = registry.inspection;
        const claim = inspection.claim("highlight");
        taken = claim;
        const sessions = frames.map(({ session }) => session);
        await work.run(() =>
          inspection.run(claim, (current) =>
            inspection.modes.change({
              modes: () => new Map(sessions.map((session) => [session, OFF])),
              check() {
                work.check();
                if (!current()) throw new ObsoleteInspection();
              },
            }),
          ),
        );
        // A frame can list its layers again while the modes turn off, so the
        // publication step matches such a frame again before the highlight
        // shows. A call whose highlight showed resolves.
        let shown = false;
        reads = true;
        const show = (latest: readonly FrameElementHighlight[]) => {
          const sessions = latest.map(({ session }) => session);
          inspection.settle(claim);
          registry.elementGeometry.supersede(sessions);
          geometry.begin(sessions, claim);
          flushSync(() =>
            publish({ kind: "elements", elements: references, frames: latest }),
          );
          shown = true;
        };
        await work
          .run(() =>
            // Another owner's claim ends the call, also while a frame that
            // listed its layers again is measured.
            inspection.run(claim, (current) =>
              publishElementHighlight(
                registry,
                scope,
                references,
                frames,
                () => work.current() && current(),
                show,
                NEXT_LIST_LIMIT,
              ),
            ),
          )
          .catch((error: unknown) => {
            if (!shown) throw error;
          });
      } catch (error) {
        // A call that took over but never showed gives the inspection back.
        // New usage, a newer call and a refused mode end it with no lost list.
        if (taken) {
          const end =
            reads && !(error instanceof ObsoleteInspection)
              ? lostElements(registry, [...pending])
              : undefined;
          await registry.inspection.fail(taken, end);
          if (operation.current === request) geometry.giveBack(publish);
        }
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
      publish,
      registry,
      report,
      visibleCurrentSessions,
    ],
  );
}
