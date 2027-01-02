/**
 * Exact instance matching over React-owned frame sessions, and the one guard
 * that decides which usage of a session the viewer's rules read.
 */

import type { MountedFrame } from "@mokly/frame";
import { FrameError, frameUsage } from "@mokly/frame/internal";
import type { CatalogueUsage, ComponentRangeRecord } from "@mokly/model";

import type { InstanceRef } from "../host/types.js";

import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";
import type { InspectedEntry, InspectedView } from "./workspace_data.js";

/** Whether the shell draws this frame in its current canvas. */
export function frameIsShown(session: ShellFrameSession): boolean {
  return (
    session.element.isConnected && session.element.getClientRects().length > 0
  );
}

/** Whether one session's complete identity matches a public instance reference. */
export function matchesFrameInstance(
  session: ShellFrameSession,
  instance: InstanceRef,
): boolean {
  return matchesFrameScope(session, instance);
}

/** Match the effective entry, step, viewport and colour scheme of a frame. */
export function matchesFrameScope(
  session: ShellFrameSession,
  reference: Omit<InstanceRef, "key">,
): boolean {
  const identity = session.identity;
  return (
    identity.entryPath === reference.screenPath &&
    identity.stepIndex === reference.stepIndex &&
    identity.viewport === reference.viewport &&
    identity.colorScheme === reference.colorScheme
  );
}

/** Whether authenticated current usage contains an instance key. */
export function frameHasInstance(
  session: ShellFrameSession,
  key: string,
): boolean {
  return (
    validFrameUsage(session) &&
    session.usage.status === "ready" &&
    session.usage.instances.some((instance) => instance.key === key)
  );
}

/** List inspectable instances owned directly by one rendered entry. */
export function frameEntryKeys(session: ShellFrameSession): readonly string[] {
  if (!validFrameUsage(session) || session.usage.status !== "ready") return [];
  return session.usage.instances
    .filter((instance) => instance.owner.kind === "entry")
    .map((instance) => instance.key);
}

/** No usable frame of a request's scope holds the instance that it names. */
export class AbsentInstanceError extends FrameError {
  constructor() {
    super("missing-instance");
  }
}

/** Resolve every exact reference before an inspection presentation mutates. */
export function matchFrameInstances(
  sessions: readonly ShellFrameSession[],
  instances: readonly InstanceRef[],
): readonly { session: ShellFrameSession; key: string }[] {
  return instances.map((instance) => {
    const session = sessions.find(
      (candidate) =>
        matchesFrameInstance(candidate, instance) &&
        frameHasInstance(candidate, instance.key),
    );
    if (!session) throw new AbsentInstanceError();
    return { session, key: instance.key };
  });
}

/** Group a validated request into the keys presented by each frame. */
export function frameTargetKeys(
  targets: readonly { session: ShellFrameSession; key: string }[],
): ReadonlyMap<ShellFrameSession, Set<string>> {
  const keys = new Map<ShellFrameSession, Set<string>>();
  for (const target of targets) {
    const current = keys.get(target.session) ?? new Set<string>();
    current.add(target.key);
    keys.set(target.session, current);
  }
  return keys;
}

/** Convert a matched session key into the complete public reference. */
export function frameInstanceRef(
  session: ShellFrameSession,
  key: string,
): InstanceRef | undefined {
  const identity = session.identity;
  if (
    !identity.viewport ||
    !identity.colorScheme ||
    !frameHasInstance(session, key)
  )
    return;
  return {
    screenPath: identity.entryPath,
    viewport: identity.viewport,
    colorScheme: identity.colorScheme,
    key,
    ...(identity.stepIndex === undefined
      ? {}
      : { stepIndex: identity.stepIndex }),
  };
}

/** Match the exact current workspace view, including entry id and effective axes. */
function matchesWorkspaceFrame(
  session: ShellFrameSession,
  data: InspectedEntry,
  view: InspectedView,
): boolean {
  const identity = session.identity;
  return (
    identity.entryPath ===
      (view.step?.screenPath ?? view.variantPath ?? data.entry.path) &&
    identity.stepIndex === view.step?.index &&
    identity.variantPath === view.variantPath &&
    identity.viewport === view.viewport &&
    identity.colorScheme === view.colorScheme
  );
}

/** Select one newest mounted session for every visible workspace view. */
export function workspaceFrameSessions(
  sessions: readonly ShellFrameSession[],
  data: InspectedEntry,
  views: readonly InspectedView[],
): readonly ShellFrameSession[] {
  return views.flatMap((view) => {
    const candidates = sessions.filter((session) =>
      matchesWorkspaceFrame(session, data, view),
    );
    const session = candidates.sort(
      (left, right) => right.generation - left.generation,
    )[0];
    return session ? [session] : [];
  });
}

/**
 * Whether ready usage is well formed and stays inside the inspector's bounds.
 * The frame's usage check throws a `FrameError` for malformed usage, whose
 * ranges do not compact or read back, or name other keys than its instances.
 * Such usage is not valid, so no reader of the guard throws for it.
 */
export function validFrameUsage(session: ShellFrameSession): boolean {
  if (session.usage.status !== "ready") return false;
  try {
    return !frameUsage(session.usage).error;
  } catch (error) {
    if (error instanceof FrameError) return false;
    throw error;
  }
}

const PENDING_USAGE: CatalogueUsage = { status: "pending" };
const UNAVAILABLE_USAGE: CatalogueUsage = { status: "unavailable" };

/**
 * A session's usage as every reader of the viewer takes it: pending while
 * its page loads or its usage is pending; unavailable without a session, for
 * a page that failed to load, for unavailable usage, for usage beyond the
 * inspector's bounds, and for malformed usage; else its ready usage.
 */
export function frameUsageState(
  session: ShellFrameSession | undefined,
): CatalogueUsage {
  if (!session || session.status === "error") return UNAVAILABLE_USAGE;
  if (session.status !== "ready" || session.usage.status === "pending")
    return PENDING_USAGE;
  return validFrameUsage(session) ? session.usage : UNAVAILABLE_USAGE;
}

/** A session's usage while the guard gives it ready, else none. */
export function readyFrameUsage(
  session: ShellFrameSession | undefined,
): Extract<CatalogueUsage, { status: "ready" }> | undefined {
  const usage = frameUsageState(session);
  return usage.status === "ready" ? usage : undefined;
}

/** The ranges of a session's usage while the guard gives it ready, else none. */
export function readyFrameRanges(
  session: ShellFrameSession | undefined,
): readonly ComponentRangeRecord[] {
  return readyFrameUsage(session)?.ranges ?? [];
}

/** Capture the session revision that an asynchronous operation is allowed to use. */
export interface ShellFrameCapture {
  generation: number;
  session: ShellFrameSession;
  usageRevision: number;
}

export function captureFrame(session: ShellFrameSession): ShellFrameCapture {
  return {
    generation: session.generation,
    session,
    usageRevision: session.usageRevision,
  };
}

/** Reject late work after evidence adoption, replacement, or disposal. */
export function currentFrameCapture(
  registry: ShellFrameRegistry,
  capture: ShellFrameCapture,
): boolean {
  const { session } = capture;
  return (
    !session.controller.signal.aborted &&
    session.generation === capture.generation &&
    session.usageRevision === capture.usageRevision &&
    registry.values().includes(session)
  );
}

/** The mount of a matched frame. A frame that failed holds no instance. */
export async function loadedFrame(
  registry: ShellFrameRegistry,
  capture: ShellFrameCapture,
): Promise<MountedFrame> {
  try {
    return await capture.session.ready;
  } catch (error) {
    if (currentFrameCapture(registry, capture)) throw new AbsentInstanceError();
    throw error;
  }
}
