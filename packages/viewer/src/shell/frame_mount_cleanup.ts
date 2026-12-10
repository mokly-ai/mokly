/** Dispose one shell frame session and release its registry ownership. */

import type { RefObject } from "react";

import { FrameError, cancelFrameMount } from "@mokly/frame/internal";

import { runCleanup } from "./cleanup.js";
import type { ShellFrameRegistry } from "./frame_registry.js";
import type { ActiveSession } from "./frame_session_usage.js";
import { hostCleanup } from "./host_cleanup.js";

export function disposeSession(
  registry: ShellFrameRegistry,
  session: ActiveSession,
  active: RefObject<ActiveSession | undefined>,
  hostMark: ((error: unknown) => void) | undefined,
): void {
  if (active.current === session) active.current = undefined;
  const unsubscribe = session.unsubscribe;
  const mounted = session.mounted;
  delete session.unsubscribe;
  delete session.mounted;
  runCleanup([
    () => session.rejectReady(new FrameError("disposed")),
    () => session.controller.abort(),
    () => hostCleanup(() => unsubscribe?.(), hostMark),
    () => hostCleanup(() => mounted?.dispose(), hostMark),
    () => cancelFrameMount(session.element),
    () => registry.remove(session),
  ]);
}
