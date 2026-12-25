/** Public pick activation over the shared shell inspection controller. */

import type { MutableRefObject, RefObject } from "react";
import { flushSync } from "react-dom";

import { usageApplied } from "../shell/frame_inspect_state.js";
import type { ShellInspectionController } from "../shell/frame_inspection_controller.js";
import type { ShellInspectionClaim } from "../shell/frame_inspection_types.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "../shell/frame_registry.js";

import type { ViewerInspectionGeometryOwnership } from "./inspection_geometry_ownership.js";
import type { ViewerInspectionPresentation } from "./inspection_layer.js";

interface PublicPickActivationInput {
  current(): boolean;
  geometry: ViewerInspectionGeometryOwnership;
  inspection: ShellInspectionController | undefined;
  pendingSessions: MutableRefObject<ReadonlySet<ShellFrameSession> | undefined>;
  pickSessions: MutableRefObject<ReadonlySet<ShellFrameSession> | undefined>;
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

/** Present pick masks and labels before resolving the public activation. */
export async function activateViewerPick({
  current,
  geometry,
  inspection,
  pendingSessions,
  pickSessions,
  publish,
  registry,
  root,
  wait,
  watchClaim,
}: PublicPickActivationInput): Promise<void> {
  if (!inspection) throw new Error("The viewer is not ready.");
  let sessions: readonly ShellFrameSession[] = [];
  let pending: ReadonlySet<ShellFrameSession> | undefined;
  try {
    // The claim holds from this call on, also through the wait, and the
    // shown frames are read after the wait.
    const started = inspection.startPick(async (_current, signal) => {
      await wait(signal);
      sessions = inspection.visibleSessions();
      pending = new Set(sessions);
      pendingSessions.current = pending;
      pickSessions.current = new Set(inspection.sessions());
      return sessions;
    });
    // The controller takes the pick's claim before `startPick` returns.
    const taken = inspection.getSnapshot().active;
    if (taken?.kind === "pick") watchClaim(inspection, taken);
    await started;
    if (!current()) return;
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
  } finally {
    if (pending && pendingSessions.current === pending)
      pendingSessions.current = undefined;
  }
}

/**
 * Wait until each shown frame has its usage. A frame mounts while the
 * entry's detail loads, and its usage stays pending until the detail
 * arrives, so a pick that starts in that time starts when the detail arrives.
 * A failed frame applies no usage, so the pick does not wait for it and fails
 * as before. The wait ends early when the pick is no longer current, and at
 * once with its listener when `signal`, the end of the pick's claim, aborts.
 */
export function viewerPickUsage(
  registry: ShellFrameRegistry | undefined,
  sessions: () => readonly ShellFrameSession[],
  current: () => boolean,
  signal: AbortSignal,
): Promise<void> {
  const waits = () =>
    !signal.aborted &&
    current() &&
    sessions().some(
      (session) =>
        (session.status === "loading" || session.status === "ready") &&
        !usageApplied(session),
    );
  if (!registry || !waits()) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      unsubscribe();
      signal.removeEventListener("abort", done);
      resolve();
    };
    const unsubscribe = registry.subscribe(() => {
      if (!waits()) done();
    });
    signal.addEventListener("abort", done, { once: true });
  });
}
