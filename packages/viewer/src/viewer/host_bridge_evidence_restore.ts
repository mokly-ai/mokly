/** One restore of the shown pick or instance highlight after new usage. */

import { FrameError } from "@mokly/frame/internal";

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
import type { ShellFrameRegistry } from "../shell/frame_registry.js";
import { ObsoleteInspection } from "../shell/inspection_work.js";

import type { ViewerInspectionGeometryOwnership } from "./inspection_geometry_ownership.js";
import type { ViewerInspectionPresentation } from "./inspection_layer.js";

interface EvidenceRestorationInput {
  current(): boolean;
  geometry: ViewerInspectionGeometryOwnership;
  inspection: ShellInspectionController;
  /** Ends the pick when another owner takes the inspection. */
  taken: (() => void) | undefined;
  presentation: Exclude<ViewerInspectionPresentation, { kind: "elements" }>;
  registry: ShellFrameRegistry;
}

type EvidenceRestoration =
  | { kind: "restored" }
  /** The usage or a frame is gone, or other work took the inspection over. */
  | { kind: "lost" }
  /** A frame rejected a request although it holds the usage. */
  | { kind: "failed"; error: unknown };

/**
 * Show the presentation again after retained sessions adopt newer evidence,
 * and tell lost evidence from a frame that refused a request. The state of
 * the frames decides, because an adapter can reject with any error code.
 */
export async function restoreViewerEvidence(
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
  presentation,
  registry,
  taken,
}: EvidenceRestorationInput): Promise<void> {
  checkCurrent(current);
  if (presentation.kind === "pick") {
    const sessions = inspection.visibleSessions();
    // The pick gives its claim up and takes a new one: no other owner. A
    // frame can run host code in the requests between them.
    inspection.cancelPick();
    checkCurrent(current);
    await inspection.startPick(sessions, { onTaken: taken });
    checkCurrent(current);
    const claim = inspection.getSnapshot().active;
    if (!claim || claim.kind !== "pick") throw new FrameError("unavailable");
    geometry.begin(sessions);
    await inspection.run(claim, () => registry.geometry.refresh(sessions));
    checkCurrent(current);
    return;
  }

  const previous = inspection.getSnapshot().active;
  const restoring = inspection.highlightInstances(
    presentation.instances,
    undefined,
    { restores: true },
  );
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
