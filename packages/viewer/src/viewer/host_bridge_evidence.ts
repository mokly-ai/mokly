/** Retained-frame evidence restoration for public viewer inspection. */

import { useCallback, useRef } from "react";
import type { MutableRefObject } from "react";

import type { PickEnd } from "../host/types.js";
import type { ShellInspectionController } from "../shell/frame_inspection_controller.js";
import { frameEntryKeys, validFrameUsage } from "../shell/frame_instances.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "../shell/frame_registry.js";

import {
  dropHighlight,
  endReplacedPick,
  useDepartedFrames,
} from "./host_bridge_departed_frames.js";
import type { ViewerElementPick } from "./host_bridge_element_pick.js";
import { refreshElementHighlight } from "./host_bridge_element_rematch.js";
import { restoreViewerEvidence } from "./host_bridge_evidence_restore.js";
import type { ViewerPickClaim } from "./host_bridge_pick_claim.js";
import type { ViewerInspectionGeometryOwnership } from "./inspection_geometry_ownership.js";
import type { ViewerInspectionPresentation } from "./inspection_layer.js";
import type { Picking } from "./picking.js";

interface EvidenceRestorationHookInput {
  active: MutableRefObject<boolean>;
  cancellation: MutableRefObject<AbortController | undefined>;
  clearInspection(reason?: PickEnd): void;
  elementPick: ViewerElementPick;
  /** End an active instance pick with `error`, and report the failure. */
  failInspection(error: unknown): void;
  geometry: ViewerInspectionGeometryOwnership;
  inspection: ShellInspectionController | undefined;
  operation: MutableRefObject<number>;
  pendingOperation: MutableRefObject<number>;
  pendingSessions: MutableRefObject<ReadonlySet<ShellFrameSession> | undefined>;
  pickClaim: ViewerPickClaim;
  picking: Picking;
  pickSessions: MutableRefObject<ReadonlySet<ShellFrameSession> | undefined>;
  presentation: MutableRefObject<ViewerInspectionPresentation | undefined>;
  publish(presentation: ViewerInspectionPresentation | undefined): void;
  registry: ShellFrameRegistry | undefined;
}

/** Coordinate successive evidence revisions with public operation ownership. */
export function useViewerEvidenceRestoration({
  active,
  cancellation,
  clearInspection,
  elementPick,
  failInspection,
  geometry,
  inspection,
  operation,
  pendingOperation,
  pendingSessions,
  pickClaim,
  picking,
  pickSessions,
  presentation,
  publish,
  registry,
}: EvidenceRestorationHookInput): (
  sessions: readonly ShellFrameSession[],
) => void {
  useDepartedFrames({ geometry, picking, presentation, publish, registry });
  const restores = useRef(0);
  return useCallback(
    (changedSessions: readonly ShellFrameSession[]) => {
      endReplacedPick(changedSessions, { elementPick, geometry, picking });
      // End what shows. A host call that waits meanwhile is an element
      // highlight, which takes over only when it shows, so it goes on.
      const end = (reason?: PickEnd) => {
        if (!pendingOperation.current) clearInspection(reason);
        else if (reason) picking.end(reason);
        else if (inspection) dropHighlight({ geometry, inspection, publish });
      };
      const changedPick = changedSessions.filter((session) =>
        pickSessions.current?.has(session),
      );
      if (picking.target === "element" && changedPick.length) {
        // An active element pick starts its frames again after a new list
        // of their layers. A pending activation, and new usage that is not
        // ready or valid, end it now, in the run of the update.
        if (
          picking.active &&
          changedPick.every((session) => validFrameUsage(session))
        )
          elementPick.restart(changedPick);
        else end({ reason: "evidence" });
        return;
      }
      if (cancellation.current && pendingOperation.current !== 0) {
        if (
          changedSessions.some((session) =>
            pendingSessions.current?.has(session),
          )
        )
          cancellation.current.abort();
      } else if (picking.activating || pendingOperation.current !== 0) {
        if (
          changedSessions.some((session) =>
            pendingSessions.current?.has(session),
          )
        )
          clearInspection({ reason: "evidence" });
        return;
      }
      if (!changedSessions.some((session) => geometry.owns(session))) return;
      const currentPresentation = presentation.current;
      if (!currentPresentation || !inspection || !registry) return;
      // New usage without a pickable instance ends a pick now, so that a
      // failure of another frame cannot end it first with another reason.
      if (
        currentPresentation.kind === "pick" &&
        changedSessions.some(
          (session) =>
            geometry.owns(session) && !frameEntryKeys(session).length,
        )
      )
        return end({ reason: "evidence" });
      // A restore has its own number, so that it never ends a host call. A
      // host call that starts later still ends the restore.
      const request = ++restores.current;
      const owner = operation.current;
      const current = () =>
        active.current &&
        restores.current === request &&
        operation.current === owner &&
        presentation.current === currentPresentation;
      if (currentPresentation.kind === "elements") {
        // Only the frames whose element state the new usage reset match again.
        void refreshElementHighlight(
          registry,
          inspection,
          currentPresentation,
          current,
          publish,
        ).catch(() => {
          if (current()) end();
        });
        return;
      }
      void restoreViewerEvidence({
        current,
        geometry,
        inspection,
        pickClaim,
        presentation: currentPresentation,
        registry,
      }).then((restoration) => {
        if (!current()) return;
        const picks = currentPresentation.kind === "pick";
        if (restoration.kind === "restored") {
          if (picks) pickSessions.current = new Set(inspection.sessions());
        } else if (restoration.kind === "lost")
          end(picks ? { reason: "evidence" } : undefined);
        else {
          end(picks ? { reason: "error" } : undefined);
          failInspection(restoration.error);
        }
      });
    },
    [
      active,
      cancellation,
      clearInspection,
      elementPick,
      failInspection,
      geometry,
      inspection,
      operation,
      pendingOperation,
      pendingSessions,
      pickClaim,
      picking,
      pickSessions,
      presentation,
      publish,
      registry,
    ],
  );
}
