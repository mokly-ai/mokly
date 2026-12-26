/**
 * The frame's Inspect state in the mounts of one shell root, under the
 * [canvas selection](../../../../docs/protocol/mokly-viewer-selection-canvas.md#clicks-by-tab).
 * While the right panel shows Inspect, each mount gets `inspect(true)`, and
 * while the Browse tab or Changes shows, `inspect(false)`. A new mount starts
 * with the state off, so a mount that arrives while the panel shows another
 * tab gets no call.
 *
 * While Inspect shows, a frame's page takes no input, the hold, until the
 * frame's mount is ready and the newest `inspect` call of that mount has
 * applied the state. A mount without the optional `inspect` takes input when
 * it is ready. The hold also keeps a ready frame until it has its usage: while
 * the entry's detail loads, its usage is pending, and an Inspect click would
 * find no instance. The hold starts again with each new mount, such as after
 * a replacement, and holds a frame that has no mount, such as one whose mount
 * a later load ended.
 */

import { useLayoutEffect, useSyncExternalStore, type RefObject } from "react";

import type { MountedFrame } from "@mokly/frame";

import { useEntryOwner } from "./entry_owner.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";
import type { ShellFrameStatus } from "./frame_session_usage.js";
import { useRetryFocus } from "./retry_focus.js";

/** The Inspect state that the viewer asked of one mount. */
interface MountInspectState {
  /** The state of the mount's newest call: off before the first call. */
  on: boolean;
  /** Whether the newest call applied its state, as a new mount's off state has. */
  applied: boolean;
  /** Counts the mount's calls, so an older call that settles changes nothing. */
  calls: number;
}

/** The Inspect state of each mount, and the hold, of one shell root. */
export class ShellFrameInspectState {
  private readonly mounts = new WeakMap<MountedFrame, MountInspectState>();
  private readonly listeners = new Set<() => void>();
  private scheduled = false;

  constructor(
    private readonly sessions: () => readonly ShellFrameSession[],
    private readonly shown: () => boolean,
  ) {}

  /**
   * Whether the page of the frame whose current session is `session` takes
   * no input: while Inspect shows, until the session is ready, its mount
   * has applied its newest usage, which is not pending, and the newest call
   * of its mount has applied the state. A frame without a session, such as
   * one whose mount a later load ended, is held.
   */
  holds(session: ShellFrameSession | undefined): boolean {
    if (!this.shown()) return false;
    const mounted = session?.status === "ready" ? session.mounted : undefined;
    if (!session || !mounted || !usageApplied(session)) return true;
    if (!mounted.inspect) return false;
    const state = this.mounts.get(mounted);
    return !(state?.on === true && state.applied);
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /**
   * Hear a change of the shown tab or of a session. Each listener reads the
   * hold again at once. The calls wait for the end of the current task, so a
   * panel that unmounts and mounts again in one commit sends none.
   */
  changed(): void {
    this.publish();
    if (this.scheduled) return;
    this.scheduled = true;
    queueMicrotask(() => {
      this.scheduled = false;
      this.apply();
    });
  }

  /** Give each mount the state of the shown tab where its newest call differs. */
  private apply(): void {
    const on = this.shown();
    for (const session of this.sessions()) {
      const mounted = session.mounted;
      if (!mounted?.inspect) continue;
      const state = this.mounts.get(mounted) ?? {
        on: false,
        applied: true,
        calls: 0,
      };
      this.mounts.set(mounted, state);
      if (state.on === on) continue;
      state.on = on;
      state.applied = false;
      const call = ++state.calls;
      // The async call turns an adapter's synchronous throw into a rejection,
      // and a call that rejects applied nothing, so the hold stays.
      void (async () => mounted.inspect?.(on))().then(
        () => {
          if (state.calls !== call) return;
          state.applied = true;
          this.publish();
        },
        () => undefined,
      );
    }
  }

  private publish(): void {
    for (const listener of this.listeners) listener();
  }
}

/** Whether a session's mount has its usage: applied, and not pending. */
export function usageApplied(session: ShellFrameSession): boolean {
  return (
    session.usage.status !== "pending" &&
    (session.appliedUsageRevision ?? session.usageRevision) >=
      session.usageRevision
  );
}

/** The subscription of a frame outside a live shell, whose hold never changes. */
function subscribeToNothing(): () => void {
  return () => undefined;
}

/**
 * The hold of one frame: whether its page takes no input. Inspect holds the
 * page under the rules above. A frame with `onCanvasInput`, whose document
 * forwards canvas input, is also held in every tab while its `status` is
 * `loading`: until its mount is ready, its document forwards no pinch, so
 * the browser would zoom the whole page. A canvas frame that `waiting` for
 * its page, such as during a deployment check, is held in the same way, with
 * or without a picture of its old page and before it has a source, because
 * a frame without its page takes no input. `session` holds the frame's
 * current session. Any other frame that mounts no document, such as one
 * without a view or a render that mounts nothing, is never held.
 */
export function useFrameHold(
  registry: ShellFrameRegistry | undefined,
  session: RefObject<ShellFrameSession | undefined>,
  frame: {
    enabled: boolean;
    onCanvasInput?: unknown;
    source: string | undefined;
    waiting?: boolean | undefined;
  },
  status: ShellFrameStatus,
): boolean {
  const state = registry?.inspectState;
  const mounts = frame.enabled && frame.source !== undefined;
  const inspectHeld = useSyncExternalStore(
    state?.subscribe ?? subscribeToNothing,
    () => mounts && state !== undefined && state.holds(session.current),
    () => false,
  );
  const canvas = frame.onCanvasInput !== undefined;
  const loads = mounts || (frame.enabled && frame.waiting === true);
  return inspectHeld || (loads && canvas && status === "loading");
}

/**
 * Try again of a frame whose `<iframe>` shows both the load and the content.
 * The pressed button leaves the page, and a held `<iframe>` is inert, so it
 * takes no focus. After the press, the frame takes focus at the first commit
 * in which it is not held, while focus is still on nothing.
 */
export function useHeldFrameRetry(frame: {
  frameRef: RefObject<HTMLIFrameElement | null>;
  held: boolean;
  retry(): void;
}): () => void {
  const recovery = useRetryFocus(useEntryOwner());
  useLayoutEffect(() => {
    const element = frame.frameRef.current;
    if (element && !frame.held) recovery.content(element);
  });
  return recovery.retry(frame.retry);
}
