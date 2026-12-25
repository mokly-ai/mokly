/**
 * The wait of a host pick, under its claim, until the shown frames can take
 * the pick: during a deployment check, the destination's frames, and the
 * usage of each shown frame.
 */

import { useEffect, useState } from "react";

import { useRouteDelivery } from "../shell/data_context.js";
import type { DetailDelivery } from "../shell/data_requests.js";
import { usageApplied } from "../shell/frame_inspect_state.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "../shell/frame_registry.js";

/** The status of the route's delivery, which a waiting pick follows. */
export class PickDelivery {
  private readonly listeners = new Set<() => void>();

  constructor(public status: DetailDelivery["status"] | undefined) {}

  set(status: DetailDelivery["status"] | undefined): void {
    if (this.status === status) return;
    this.status = status;
    for (const listener of [...this.listeners]) listener();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}

/**
 * The route delivery for a pick. It changes after the effects that mount the
 * frames of the same commit, so a pick that sees the end of a check also
 * sees the destination's frames.
 */
export function usePickDelivery(): PickDelivery {
  const status = useRouteDelivery()?.status;
  const [delivery] = useState(() => new PickDelivery(status));
  useEffect(() => delivery.set(status), [delivery, status]);
  return delivery;
}

interface PickFramesInput {
  current(): boolean;
  delivery: PickDelivery;
  registry: ShellFrameRegistry | undefined;
  sessions(): readonly ShellFrameSession[];
  /** The end of the pick's claim, which ends the wait and its listeners. */
  signal: AbortSignal;
}

/**
 * Wait until the shown frames can take the pick. During a deployment check,
 * the frames of the destination wait for their page, so the pick waits for
 * the check. A frame mounts while the entry's detail loads, and its usage
 * stays pending until the detail arrives, so the pick also waits until each
 * shown frame has its usage. A failed frame applies no usage, so the pick
 * does not wait for it and fails as before. After another deployment
 * replaced the catalogue, nothing arrives, so the pick does not wait, and a
 * wait ends. The wait also ends early when the pick is no longer current.
 */
export function viewerPickFrames({
  current,
  delivery,
  registry,
  sessions,
  signal,
}: PickFramesInput): Promise<void> {
  const waits = () =>
    !signal.aborted &&
    current() &&
    delivery.status !== "replaced" &&
    (delivery.status === "checking" ||
      sessions().some(
        (session) =>
          (session.status === "loading" || session.status === "ready") &&
          !usageApplied(session),
      ));
  if (!registry || !waits()) return Promise.resolve();
  return new Promise((resolve) => {
    const check = () => {
      if (!waits()) done();
    };
    const done = () => {
      unsubscribe();
      unwatch();
      signal.removeEventListener("abort", done);
      resolve();
    };
    const unsubscribe = registry.subscribe(check);
    const unwatch = delivery.subscribe(check);
    signal.addEventListener("abort", done, { once: true });
  });
}
