/** Public pick activation over the shared shell inspection controller. */

import type { MutableRefObject, RefObject } from "react";
import { flushSync } from "react-dom";

import type { ShellInspectionController } from "../shell/frame_inspection_controller.js";
import type { ShellInspectionClaim } from "../shell/frame_inspection_types.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "../shell/frame_registry.js";
import { ObsoleteInspection } from "../shell/inspection_work.js";

import type { ViewerInspectionGeometryOwnership } from "./inspection_geometry_ownership.js";
import type { ViewerInspectionPresentation } from "./inspection_layer.js";

interface PublicPickActivationInput {
  current(): boolean;
  geometry: ViewerInspectionGeometryOwnership;
  inspection: ShellInspectionController | undefined;
  pendingSessions: MutableRefObject<ReadonlySet<ShellFrameSession> | undefined>;
  pickSessions: MutableRefObject<ReadonlySet<ShellFrameSession> | undefined>;
  presentation: MutableRefObject<ViewerInspectionPresentation | undefined>;
  publish(presentation: ViewerInspectionPresentation): void;
  registry: ShellFrameRegistry | undefined;
  root: RefObject<HTMLElement | null>;
  /** Wait, under the pick's claim, until the shown frames can take the pick. */
  wait(signal: AbortSignal): Promise<void>;
  /** Watch the pick's claim from the call that takes it. */
  watchClaim(
    inspection: ShellInspectionController,
    claim: ShellInspectionClaim,
  ): void;
}

/**
 * Present pick masks and labels before resolving the public activation. The
 * highlight before the pick stays kept until the result commits the pick.
 */
export async function activateViewerPick({
  current,
  geometry,
  inspection,
  pendingSessions,
  pickSessions,
  presentation,
  publish,
  registry,
  root,
  wait,
  watchClaim,
}: PublicPickActivationInput): Promise<(() => void) | undefined> {
  if (!inspection) throw new Error("The viewer is not ready.");
  let sessions: readonly ShellFrameSession[] = [];
  // The pick takes both frame lists at its call, as a highlight does, so a
  // newer call that takes them later keeps them. The wait ends also when
  // the pick ends, so after it the pick fills a list only while that list
  // is still its own.
  const pending = new Set<ShellFrameSession>();
  const picked = new Set<ShellFrameSession>();
  pendingSessions.current = pending;
  pickSessions.current = picked;
  try {
    // The claim holds from this call on, also through the wait, and the
    // shown frames are read after the wait.
    const started = inspection.startPick(async (claimed, signal) => {
      await wait(signal);
      if (!current() || !claimed() || signal.aborted)
        throw new ObsoleteInspection();
      sessions = inspection.visibleSessions();
      if (pendingSessions.current === pending)
        for (const session of sessions) pending.add(session);
      if (pickSessions.current === picked)
        for (const session of inspection.sessions()) picked.add(session);
      return sessions;
    }, false);
    // The controller takes the pick's claim before `startPick` returns.
    const taken = inspection.getSnapshot().active;
    if (taken?.kind === "pick") watchClaim(inspection, taken);
    await started;
    if (!current()) return;
    geometry.setAside(presentation.current);
    geometry.begin(sessions);
    flushSync(() => publish({ kind: "pick" }));
    const claim = inspection.getSnapshot().active;
    if (!claim || claim.kind !== "pick")
      throw new Error("The viewer is not ready.");
    await inspection.run(
      claim,
      () => registry?.geometry.refresh(sessions) ?? Promise.resolve(),
    );
    if (current()) root.current?.focus({ preventScroll: true });
    return () => inspection.settle(claim);
  } catch (error) {
    if (pickSessions.current === picked) pickSessions.current = undefined;
    throw error;
  } finally {
    if (pendingSessions.current === pending)
      pendingSessions.current = undefined;
  }
}
