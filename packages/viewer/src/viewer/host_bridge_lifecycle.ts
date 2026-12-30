/** React lifecycle ownership for the public viewer host bridge. */

import { useEffect, useLayoutEffect } from "react";
import type { MutableRefObject } from "react";

import type { FrameEvent } from "@mokly/frame";

import type { PickEnd } from "../host/types.js";
import { runCleanup } from "../shell/cleanup.js";
import { useShellComparisonMode } from "../shell/comparison_mode.js";
import type { ShellInspectionController } from "../shell/frame_inspection_controller.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "../shell/frame_registry.js";
import { useShellKeyAction } from "../shell/shell_key_bindings.js";

import { deferHostBridgeFailure } from "./host_bridge_failure.js";
import type { Picking } from "./picking.js";

interface HostBridgeLifecycleInput {
  active: MutableRefObject<boolean>;
  cancellation: MutableRefObject<AbortController | undefined>;
  clearInspection(reason?: PickEnd): void;
  evidenceChanged(sessions: readonly ShellFrameSession[]): void;
  failureOwner: object;
  inspection: ShellInspectionController | undefined;
  navigationEnd: MutableRefObject<(() => void) | undefined>;
  picking: Picking;
  receive(session: ShellFrameSession, event: FrameEvent): void;
  registry: ShellFrameRegistry | undefined;
  replaced(): boolean;
}

/** Own host subscriptions and drain them before forwarding cleanup failures. */
export function useHostBridgeLifecycle({
  active,
  cancellation,
  clearInspection,
  evidenceChanged,
  failureOwner,
  inspection,
  navigationEnd,
  picking,
  receive,
  registry,
  replaced,
}: HostBridgeLifecycleInput): void {
  const mode = useShellComparisonMode();
  useLayoutEffect(() => {
    if (!registry) return;
    active.current = true;
    navigationEnd.current = () => {
      clearInspection({ reason: "navigation" });
      picking.ends.deliver();
    };
    const unsubscribe = registry.subscribeEvents(receive);
    let revisions = usageRevisions(registry.values());
    const unsubscribeRegistry = registry.subscribe(() => {
      const sessions = registry.values();
      // The first usage of a frame that mounted while its detail loaded
      // changes no evidence: no inspection can use pending usage.
      const changedEvidence = sessions.filter((session) => {
        const seen = revisions.get(session);
        return (
          seen !== undefined &&
          !seen.pending &&
          seen.revision !== session.usageRevision
        );
      });
      revisions = usageRevisions(sessions);
      if (changedEvidence.length) evidenceChanged(changedEvidence);
    });
    return () => {
      try {
        runCleanup([
          () =>
            picking.end(replaced() ? { reason: "source-change" } : undefined),
          () => {
            active.current = false;
            cancellation.current?.abort();
          },
          () => {
            navigationEnd.current = undefined;
          },
          unsubscribe,
          unsubscribeRegistry,
          () => picking.ends.deliverToCaller(),
          // Last, so it also ends a pick that the host starts in `onPickEnd`.
          () => void inspection?.clear(),
        ]);
      } catch (error) {
        deferHostBridgeFailure(failureOwner, error);
      }
    };
  }, [
    active,
    cancellation,
    clearInspection,
    evidenceChanged,
    failureOwner,
    inspection,
    navigationEnd,
    picking,
    receive,
    registry,
    replaced,
  ]);

  useShellKeyAction("endPick", () => {
    if (!registry || (!picking.active && !picking.activating)) return false;
    clearInspection({ reason: "escape" });
    picking.ends.deliver();
    return true;
  });

  useEffect(() => {
    if (mode !== "current") clearInspection({ reason: "navigation" });
    registry?.refreshGeometry();
  }, [clearInspection, mode, registry]);
}

/** The usage revision of each session, and whether its usage is pending. */
function usageRevisions(
  sessions: readonly ShellFrameSession[],
): Map<ShellFrameSession, { revision: number; pending: boolean }> {
  return new Map(
    sessions.map((session) => [
      session,
      {
        revision: session.usageRevision,
        pending: session.usage.status === "pending",
      },
    ]),
  );
}
