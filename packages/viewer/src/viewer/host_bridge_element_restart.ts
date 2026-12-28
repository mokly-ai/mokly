/** The restart of a frame's element pick after a usage update of the frame. */

import type { PickEnd } from "../host/types.js";
import type { ElementMountedFrame } from "../shell/frame_element_session.js";
import { captureFrame, currentFrameCapture } from "../shell/frame_instances.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "../shell/frame_registry.js";

interface FramePickRestartInput {
  /** Every frame whose element pick the pick started, which its end stops. */
  enabled: Map<ShellFrameSession, ElementMountedFrame>;
  end(reason: PickEnd, error?: unknown): void;
  /** The frames whose clicks pick nothing until their pick starts again. */
  held: Set<ShellFrameSession>;
  registry: ShellFrameRegistry;
  session: ShellFrameSession;
  /** Whether the element pick that waits is still the active one. */
  valid(): boolean;
}

/**
 * A usage update ends the frame's own element pick without an event. Wait
 * for a list of the frame's layers for the new usage revision, then give the
 * frame mode `off` and start its element pick again. A click in the
 * frame picks nothing from the update until that start settles. Any other
 * result of the wait ends the pick once with `evidence`, and a rejected
 * frame call ends it once with `error`. A wait whose frame another path took
 * over, a removal or a newer update of the same frame, ends nothing.
 */
export async function restartFramePick({
  enabled,
  end,
  held,
  registry,
  session,
  valid,
}: FramePickRestartInput): Promise<void> {
  const capture = captureFrame(session);
  const current = () => valid() && currentFrameCapture(registry, capture);
  held.add(session);
  let ended: PickEnd | undefined;
  let failure: unknown;
  try {
    const state = await registry.elements.prepare(session);
    if (!current()) return;
    if (state.kind === "ready") {
      await registry.inspection.modes.send(session, state.mounted, {
        keys: [],
        mode: "off",
      });
      if (!current()) return;
      enabled.set(session, state.mounted);
      await state.mounted.pickElements(true);
    } else ended = { reason: "evidence" };
  } catch (error) {
    ended = { reason: "error" };
    failure = error;
  }
  if (!current()) return;
  // The end runs outside the catch, so an exception of the host stays its own.
  if (ended) end(ended, failure);
  else held.delete(session);
}
