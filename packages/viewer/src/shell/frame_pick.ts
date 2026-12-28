/** The activation of an instance pick under its claim. */

import { FrameError } from "@mokly/frame/internal";

import {
  captureFrame,
  currentFrameCapture,
  frameEntryKeys,
  validFrameUsage,
} from "./frame_instances.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";

/**
 * The frames of a pick, or a function that gives them under the pick's
 * claim, such as after a wait for their usage. The end of the claim aborts
 * its `signal`.
 */
export type ShellPickScope =
  | readonly ShellFrameSession[]
  | ((
      current: () => boolean,
      signal: AbortSignal,
    ) => Promise<readonly ShellFrameSession[]>);

/**
 * Put each frame of `scope` in pick mode after every other frame left its
 * highlight. Each frame must be ready, with valid usage and entry keys.
 */
export async function activateFramePick(
  registry: ShellFrameRegistry,
  scope: ShellPickScope,
  current: () => boolean,
  signal: AbortSignal,
): Promise<void> {
  const sessions =
    typeof scope === "function" ? await scope(current, signal) : scope;
  // The usage comes before the wait for each frame's page, because a frame
  // whose usage cannot arrive, such as after another deployment replaced
  // the catalogue, can wait for its page with no limit.
  if (sessions.some((session) => !validFrameUsage(session)))
    throw new FrameError("unavailable");
  const captures = sessions.map(captureFrame);
  await Promise.all(captures.map(({ session }) => session.ready));
  await registry.inspection.modes.change({
    modes: () =>
      new Map(
        sessions.map((session) => [
          session,
          { keys: frameEntryKeys(session), mode: "pick" },
        ]),
      ),
    check() {
      if (
        !current() ||
        !captures.length ||
        captures.some(
          (capture) =>
            !currentFrameCapture(registry, capture) ||
            capture.session.status !== "ready" ||
            !validFrameUsage(capture.session) ||
            !frameEntryKeys(capture.session).length,
        )
      )
        throw new FrameError("unavailable");
    },
  });
}
