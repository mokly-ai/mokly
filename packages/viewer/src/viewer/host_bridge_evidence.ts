/** Retained-frame evidence restoration for public viewer inspection. */

import { useCallback } from "react";
import type { MutableRefObject } from "react";

import { FrameError } from "@mokly/frame/internal";

import type { PickEnd } from "../host/types.js";
import type { ShellInspectionController } from "../shell/frame_inspection_controller.js";
import {
  captureFrame,
  currentFrameCapture,
  frameEntryKeys,
  frameHasInstance,
  matchesFrameInstance,
  validFrameUsage,
  type ShellFrameCapture,
} from "../shell/frame_instances.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "../shell/frame_registry.js";
import { ObsoleteInspection } from "../shell/inspection_work.js";

import {
  endReplacedPick,
  useDepartedFrames,
} from "./host_bridge_departed_frames.js";
import type { ViewerElementPick } from "./host_bridge_element_pick.js";
import { refreshElementHighlight } from "./host_bridge_element_rematch.js";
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

interface EvidenceRestorationInput {
  current(): boolean;
  geometry: ViewerInspectionGeometryOwnership;
  inspection: ShellInspectionController;
  pickClaim: ViewerPickClaim;
  presentation: Exclude<ViewerInspectionPresentation, { kind: "elements" }>;
  registry: ShellFrameRegistry;
}

type EvidenceRestoration =
  | { kind: "restored" }
  /** The usage or a frame is gone, or other work took the inspection over. */
  | { kind: "lost" }
  /** A frame rejected a request although it holds the usage. */
  | { kind: "failed"; error: unknown };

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
  return useCallback(
    (changedSessions: readonly ShellFrameSession[]) => {
      endReplacedPick(changedSessions, { geometry, picking, pickSessions });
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
      // New usage without a pickable instance ends a pick now, so that a
      // failure of another frame cannot end it first with another reason.
      if (
        currentPresentation.kind === "pick" &&
        changedSessions.some(
          (session) =>
            geometry.owns(session) && !frameEntryKeys(session).length,
        )
      )
        return clearInspection({ reason: "evidence" });
      const request = ++operation.current;
      const current = () =>
        active.current &&
        operation.current === request &&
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
          if (current()) clearInspection();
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
          clearInspection(picks ? { reason: "evidence" } : undefined);
        else {
          if (!picks) clearInspection();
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

/**
 * Show the presentation again after retained sessions adopt newer evidence,
 * and tell lost evidence from a frame that refused a request. The state of
 * the frames decides, because an adapter can reject with any error code.
 */
async function restoreViewerEvidence(
  input: EvidenceRestorationInput,
): Promise<EvidenceRestoration> {
  const captures = input.inspection.visibleSessions().map(captureFrame);
  try {
    await reapplyPresentation(input);
    return { kind: "restored" };
  } catch (error) {
    return error instanceof ObsoleteInspection ||
      !holdsEvidence(input, captures)
      ? { kind: "lost" }
      : { kind: "failed", error };
  }
}

/** Whether the frames still hold everything that the presentation shows. */
function holdsEvidence(
  { presentation, registry }: EvidenceRestorationInput,
  captures: readonly ShellFrameCapture[],
): boolean {
  const usable = captures.filter(
    (capture) =>
      currentFrameCapture(registry, capture) &&
      capture.session.status === "ready" &&
      validFrameUsage(capture.session),
  );
  if (presentation.kind === "instances")
    return presentation.instances.every((instance) =>
      usable.some(
        ({ session }) =>
          matchesFrameInstance(session, instance) &&
          frameHasInstance(session, instance.key),
      ),
    );
  return (
    captures.length > 0 &&
    usable.length === captures.length &&
    usable.every(({ session }) => frameEntryKeys(session).length > 0)
  );
}

/** Reapply masks and geometry after retained sessions adopt newer evidence. */
async function reapplyPresentation({
  current,
  geometry,
  inspection,
  pickClaim,
  presentation,
  registry,
}: EvidenceRestorationInput): Promise<void> {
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
    return;
  }

  const previous = inspection.getSnapshot().active;
  const restoring = inspection.highlightInstances(presentation.instances);
  // The restore took its claim, unless it failed before. A frame that leaves
  // before the frames answer then releases this claim, not the earlier one.
  const claim = inspection.getSnapshot().active;
  if (claim && claim !== previous) geometry.follow(claim);
  const activation = await restoring;
  checkCurrent(current);
  if (!activation) throw new FrameError("missing-instance");
  geometry.begin(activation.sessions, activation.claim);
  try {
    await inspection.run(activation.claim, () =>
      registry.geometry.refresh(activation.sessions),
    );
  } catch (error) {
    // A failed measurement keeps the highlight, as every other refresh of it
    // does, so that the layer reports the failure.
    if (error instanceof ObsoleteInspection) throw error;
  }
  checkCurrent(current);
}

function checkCurrent(current: () => boolean): void {
  if (!current()) throw new ObsoleteInspection();
}
