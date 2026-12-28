/** Usage adoption for one mounted frame session, including mount completion. */

import { FrameError } from "@mokly/frame/internal";
import type { CatalogueUsage } from "@mokly/model";

import { adoptedFrameReadiness } from "./frame_readiness.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";

/**
 * Lifecycle status that a mounted frame reports to its React owner. An
 * outdated frame failed because an earlier Mokly built its page, so trying
 * again cannot help.
 */
export type ShellFrameStatus =
  "error" | "loading" | "outdated" | "ready" | "unavailable";

/** Frame session with the private state its mount and usage updates share. */
export interface ActiveSession extends ShellFrameSession {
  appliedUsageRevision: number;
  initializing: boolean;
  rejectReady(error: unknown): void;
  /** A frame event reported a failure, which only a new mount ends. */
  failed?: boolean;
  unsubscribe?: () => void;
  updates: Promise<void>;
}

/** Adopt changed usage on a mounted session without replacing its document. */
export async function adoptUsage(
  registry: ShellFrameRegistry,
  session: ActiveSession,
  usage: CatalogueUsage,
  replace: () => void,
  setStatus: (status: ShellFrameStatus) => void,
): Promise<void> {
  const revision = ++session.usageRevision;
  session.usage = usage;
  const mounted = session.mounted;
  if (!mounted || session.initializing) {
    registry.changed();
    return;
  }
  if (!mounted.updateUsage) {
    // The listeners of the change read that the frame leaves.
    if (!session.replacing) {
      session.replacing = true;
      replace();
    }
    registry.changed();
    return;
  }
  const update = session.updates
    .catch(() => undefined)
    .then(async () => {
      if (
        session.controller.signal.aborted ||
        session.usageRevision !== revision
      )
        return;
      await mounted.updateUsage!(usage);
      session.appliedUsageRevision = Math.max(
        session.appliedUsageRevision,
        revision,
      );
    });
  session.updates = update;
  const readiness = adoptedFrameReadiness(
    session.controller.signal,
    update.then(() => mounted),
  );
  session.rejectReady(new FrameError("disposed"));
  session.ready = readiness.promise;
  session.rejectReady = readiness.reject;
  void session.ready.catch(() => undefined);
  registry.changed();
  await update.then(
    () => {
      if (
        !session.controller.signal.aborted &&
        session.usageRevision === revision &&
        !session.failed
      ) {
        setStatus("ready");
        session.status = "ready";
        registry.changed();
      }
    },
    () => {
      if (
        !session.controller.signal.aborted &&
        session.usageRevision === revision
      ) {
        setStatus("error");
        session.status = "error";
        registry.changed();
      }
    },
  );
}

/**
 * Apply every usage revision adopted while the adapter mounted, then run
 * `finish` in the same task as the final revision check. An adoption before
 * that check joins this loop; a later one sees an initialized session and
 * takes the mounted-update path, so no adopted revision is skipped.
 */
export async function finishMountedUsage(
  registry: ShellFrameRegistry,
  session: ActiveSession,
  replace: () => void,
  finish: () => void,
): Promise<void> {
  const mounted = session.mounted;
  if (!mounted) return;
  while (
    !session.controller.signal.aborted &&
    session.appliedUsageRevision < session.usageRevision
  ) {
    if (!mounted.updateUsage) {
      if (!session.replacing) {
        session.replacing = true;
        replace();
      }
      return;
    }
    const revision = session.usageRevision;
    try {
      await mounted.updateUsage(session.usage);
      session.appliedUsageRevision = revision;
      registry.changed();
    } catch (error) {
      if (revision === session.usageRevision) throw error;
    }
  }
  if (!session.controller.signal.aborted) finish();
}
