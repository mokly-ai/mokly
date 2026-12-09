/**
 * The host's scrolls of a frame's page to an instance. The canvas selection
 * hears each scroll only after it resolved, with the session whose page
 * moved, so the selected instance can take the copy that the scroll brought
 * into view. A scroll that fails tells no listener. Only the host's
 * `scrollToInstance` passes through here, so it is the one scroll that moves
 * the chosen copy. The shell's own scroll to an instance names its copy, and
 * the selection keeps it.
 */

import type { InstanceRef } from "../host/types.js";

import { matchFrameInstances } from "./frame_instances.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";

type HostScrollListener = (session: ShellFrameSession, key: string) => void;

/** The listeners of one registry's host scrolls. */
export class HostInstanceScrolls {
  private readonly listeners = new Set<HostScrollListener>();

  subscribe(listener: HostScrollListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * Wait for a host scroll of a session's page to the instance `key`, then
   * tell each listener. A scroll that fails tells none and passes its
   * failure on.
   */
  async notifyAfter(
    scroll: Promise<void>,
    session: ShellFrameSession,
    key: string,
  ): Promise<void> {
    await scroll;
    this.scrolled(session, key);
  }

  private scrolled(session: ShellFrameSession, key: string): void {
    for (const listener of this.listeners) listener(session, key);
  }
}

/**
 * Scroll the page of the shown frame that holds an instance to that
 * instance, for the host's `scrollToInstance`.
 */
export async function scrollToInstanceForHost(
  registry: ShellFrameRegistry,
  instance: InstanceRef,
): Promise<void> {
  const inspection = registry.inspection;
  const target = matchFrameInstances(inspection.visibleSessions(), [
    instance,
  ])[0]!;
  await registry.hostScrolls.notifyAfter(
    inspection.scrollToInstance(instance, [target.session]),
    target.session,
    target.key,
  );
}
