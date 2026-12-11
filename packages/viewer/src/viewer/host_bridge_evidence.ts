/** Retained-frame evidence restoration for public viewer inspection. */

import { useCallback } from "react";
import type { MutableRefObject } from "react";

import { FrameError } from "@mokly/frame/internal";

import type { InstanceRef, PickEnd } from "../host/types.js";
import { measureElementHighlight } from "../shell/frame_element_inspection.js";
import type { ShellInspectionController } from "../shell/frame_inspection_controller.js";
import {
  matchesFrameInstance,
  validFrameUsage,
} from "../shell/frame_instances.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "../shell/frame_registry.js";
import { ObsoleteInspection } from "../shell/inspection_work.js";

import type { ViewerElementPick } from "./host_bridge_element_pick.js";
import type { ViewerPickClaim } from "./host_bridge_pick_claim.js";
import type { ViewerInspectionGeometryOwnership } from "./inspection_geometry_ownership.js";
import type { ViewerInspectionPresentation } from "./inspection_layer.js";
import type { Picking } from "./picking.js";

interface EvidenceRestorationHookInput {
  active: MutableRefObject<boolean>;
  cancellation: MutableRefObject<AbortController | undefined>;
  clearInspection(reason?: PickEnd): void;
  elementPick: ViewerElementPick;
  geometry: ViewerInspectionGeometryOwnership;
  inspection: ShellInspectionController | undefined;
  operation: MutableRefObject<number>;
  pendingOperation: MutableRefObject<number>;
  pendingSessions: MutableRefObject<ReadonlySet<ShellFrameSession> | undefined>;
  pickClaim: ViewerPickClaim;
  picking: Picking;
  pickSessions: MutableRefObject<ReadonlySet<ShellFrameSession> | undefined>;
  presentation: MutableRefObject<ViewerInspectionPresentation | undefined>;
  publish(presentation: ViewerInspectionPresentation): void;
  registry: ShellFrameRegistry | undefined;
}

interface EvidenceRestorationInput {
  current(): boolean;
  geometry: ViewerInspectionGeometryOwnership;
  inspection: ShellInspectionController;
  pickClaim: ViewerPickClaim;
  presentation: Exclude<ViewerInspectionPresentation, { kind: "elements" }>;
  registry: ShellFrameRegistry;
}

/** Coordinate successive evidence revisions with public operation ownership. */
export function useViewerEvidenceRestoration({
  active,
  cancellation,
  clearInspection,
  elementPick,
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
  return useCallback(
    (changedSessions: readonly ShellFrameSession[]) => {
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
        else clearInspection({ reason: "evidence" });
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
      const request = ++operation.current;
      const current = () =>
        active.current &&
        operation.current === request &&
        presentation.current === currentPresentation;
      if (currentPresentation.kind === "elements") {
        void measureElementHighlight(
          registry,
          inspection.visibleSessions(),
          currentPresentation.elements,
          current,
        ).then(
          (frames) => {
            if (!current()) return;
            const sessions = frames.map(({ session }) => session);
            registry.elementGeometry.supersede(sessions);
            geometry.begin(sessions);
            publish({ ...currentPresentation, frames });
          },
          () => {
            if (current()) clearInspection();
          },
        );
        return;
      }
      void restoreViewerEvidence({
        current,
        geometry,
        inspection,
        pickClaim,
        presentation: currentPresentation,
        registry,
      })
        .then(() => {
          if (current() && currentPresentation.kind === "pick")
            pickSessions.current = new Set(inspection.sessions());
        })
        .catch(() => {
          if (current())
            clearInspection(
              currentPresentation.kind === "pick"
                ? { reason: "evidence" }
                : undefined,
            );
        });
    },
    [
      active,
      cancellation,
      clearInspection,
      elementPick,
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

/** Identify mounted sessions addressed by a pending exact highlight request. */
export function viewerInstanceSessions(
  inspection: ShellInspectionController,
  instances: readonly InstanceRef[],
): readonly ShellFrameSession[] {
  return inspection
    .visibleSessions()
    .filter((session) =>
      instances.some((instance) => matchesFrameInstance(session, instance)),
    );
}

/** Reapply masks and geometry after retained sessions adopt newer evidence. */
async function restoreViewerEvidence({
  current,
  geometry,
  inspection,
  pickClaim,
  presentation,
  registry,
}: EvidenceRestorationInput): Promise<readonly ShellFrameSession[]> {
  checkCurrent(current);
  if (presentation.kind === "pick") {
    const sessions = inspection.visibleSessions();
    // The restore takes the pick's claim again; it is not another owner.
    await pickClaim.replace(() => {
      inspection.cancelPick();
      return inspection.startPick(sessions);
    });
    checkCurrent(current);
    const claim = inspection.getSnapshot().active;
    if (!claim || claim.kind !== "pick") throw new FrameError("unavailable");
    geometry.begin(sessions);
    await inspection.run(claim, () => registry.geometry.refresh(sessions));
    checkCurrent(current);
    return sessions;
  }

  const activation = await inspection.highlightInstances(
    presentation.instances,
  );
  checkCurrent(current);
  if (!activation) throw new FrameError("missing-instance");
  geometry.begin(activation.sessions);
  await inspection.run(activation.claim, () =>
    registry.geometry.refresh(activation.sessions),
  );
  checkCurrent(current);
  return activation.sessions;
}

function checkCurrent(current: () => boolean): void {
  if (!current()) throw new ObsoleteInspection();
}
