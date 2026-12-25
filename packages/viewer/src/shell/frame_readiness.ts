/** Promise ownership for frame mount and evidence-update readiness. */

import type { MountedFrame } from "@mokly/frame";
import { FrameError } from "@mokly/frame/internal";

import type { ShellFrameSession } from "./frame_registry.js";

interface InitialFrameReadiness {
  promise: Promise<MountedFrame>;
  reject(error: unknown): void;
  resolve(frame: MountedFrame): void;
}

interface AdoptedFrameReadiness {
  promise: Promise<MountedFrame>;
  reject(error: unknown): void;
}

/** Create readiness settled by the adapter that owns an initial mount. */
export function mountedFrameReadiness(): InitialFrameReadiness {
  let reject = (_error: unknown): void => undefined;
  let resolve = (_frame: MountedFrame): void => undefined;
  const promise = new Promise<MountedFrame>((ready, fail) => {
    resolve = ready;
    reject = fail;
  });
  return { promise, reject, resolve };
}

/** Fence adopted evidence readiness with explicit supersession and session abort. */
export function adoptedFrameReadiness(
  signal: AbortSignal,
  readiness: Promise<MountedFrame>,
): AdoptedFrameReadiness {
  let rejectReady = (_error: unknown): void => undefined;
  const promise = new Promise<MountedFrame>((resolve, reject) => {
    let settled = false;
    const finish = (action: () => void) => {
      if (settled) return;
      settled = true;
      signal.removeEventListener("abort", aborted);
      action();
    };
    const aborted = () => finish(() => reject(new FrameError("disposed")));
    rejectReady = (error) => finish(() => reject(error));
    if (signal.aborted) aborted();
    else signal.addEventListener("abort", aborted, { once: true });
    void readiness.then(
      (mounted) => finish(() => resolve(mounted)),
      (error: unknown) => finish(() => reject(error)),
    );
  });
  return { promise, reject: rejectReady };
}

/**
 * The mount of a session once its adapter applied the latest usage. Before
 * that, a measurement has the boxes of the usage that it replaced, or fails
 * for an instance that only the latest usage has.
 */
export async function adoptedMount(
  session: ShellFrameSession,
): Promise<MountedFrame> {
  for (;;) {
    const { ready } = session;
    try {
      const mounted = await ready;
      if (ready === session.ready) return mounted;
    } catch (error) {
      if (ready === session.ready) throw error;
    }
  }
}
