/** How the frame modes ask a frame, and wait for its answer. */

import { frameIsShown } from "./frame_instances.js";
import type { ShellFrameSession } from "./frame_registry.js";
import { untilObsolete } from "./inspection_work.js";

/** Whether the reader sees the frame; one outside a page is not seen. */
export function shown(session: ShellFrameSession): boolean {
  return session.element.isConnected === true && frameIsShown(session);
}

/** Collect a wait, whose rejection stays handled when the loop ends early. */
export function hold(waits: Promise<unknown>[], wait: Promise<unknown>): void {
  wait.catch(() => undefined);
  waits.push(wait);
}

/** Run a frame request, and turn its immediate failure into a rejection. */
export async function attempt(request: () => Promise<void>): Promise<void> {
  await request();
}

/** Wait for an answer of a frame until the frame leaves. */
export async function during(
  { controller: { signal } }: ShellFrameSession,
  answer: Promise<unknown>,
): Promise<void> {
  // A frame that left during its request leaves no other handler.
  answer.catch(() => undefined);
  try {
    await untilObsolete([signal], () => answer);
  } catch (error) {
    if (!signal.aborted) throw error;
  }
}

/** Whether a frame rejected a request because its mount ended. */
export function isDisposed(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "disposed"
  );
}
