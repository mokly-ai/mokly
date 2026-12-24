/**
 * Late frames, under the
 * [canvas frames contract](../../../../docs/protocol/mokly-shell-device-chrome.md#canvas-frames).
 * A canvas frame is late when its page is not ready `LATE_FRAME_DELAY_MS`
 * after its load starts: at a switch, at a first page load, at a later load
 * of the same frame, and while the frame waits before its load, such as for
 * a deployment check. The late state ends at once when the page is ready,
 * when it fails, and when the frame goes away. No time limit fails a slow
 * frame. A late frame that showed a page earlier keeps that page under the
 * veil; one with no earlier page shows the note alone.
 *
 * While at least one shown frame of a stage is late, the stage holds one
 * status for assistive technology. A frame that the canvas leaves out, such
 * as one that the Frames filter or the compact layout hides, or a live frame
 * while the canvas compares, does not count.
 */

import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import type { CanvasFrameLate } from "@mokly/ui/canvas-frame";

import type { ShellFrameStatus } from "./frame_session_usage.js";

/** How long a frame's page may take before the frame is late. */
export const LATE_FRAME_DELAY_MS = 1000;

/** The shown late frames of one stage. */
export class LateFrames {
  readonly #late = new Set<object>();
  readonly #listeners = new Set<() => void>();

  /** Whether a shown frame of the stage is late. */
  readonly any = (): boolean => this.#late.size > 0;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  /** Count `frame` as late until the returned call. */
  add(frame: object): () => void {
    this.#late.add(frame);
    this.#publish();
    return () => {
      this.#late.delete(frame);
      this.#publish();
    };
  }

  #publish(): void {
    for (const listener of this.#listeners) listener();
  }
}

/** The late frames of the stage that holds the frame that reads it. */
export const LateFramesContext = createContext<LateFrames | undefined>(
  undefined,
);

/** A stage's late frames, and whether one of them is late. */
export function useStageLateFrames(): { frames: LateFrames; loading: boolean } {
  const [frames] = useState(() => new LateFrames());
  const loading = useSyncExternalStore(
    frames.subscribe,
    frames.any,
    () => false,
  );
  return { frames, loading };
}

/** What a frame's late state is decided from. */
export interface LateFrameInput {
  /** Advances when a new element replaces the frame's element. */
  generation: number;
  status: ShellFrameStatus;
  /** Whether the frame waits before it loads its page. */
  waiting: boolean;
}

/**
 * Whether the frame's element showed a ready page, which a later load keeps
 * until the new page paints. A new element starts empty.
 */
function useKeptPage(status: ShellFrameStatus, generation: number): boolean {
  const kept = useRef({ generation, shown: false });
  if (kept.current.generation !== generation)
    kept.current = { generation, shown: false };
  if (status === "ready") kept.current.shown = true;
  return kept.current.shown;
}

/**
 * The late state of one canvas frame, which `shown` counts for its stage's
 * status while the canvas shows the frame.
 */
export function useFrameLate(
  frame: LateFrameInput,
  shown: boolean,
): CanvasFrameLate | undefined {
  const pending = frame.status === "loading" || frame.waiting;
  const kept = useKeptPage(frame.status, frame.generation);
  // Each stretch of time in which the frame's page is not ready has its own
  // identity, so the timer of an earlier stretch makes no later one late.
  const stretch = useRef<object | undefined>(undefined);
  if (!pending) stretch.current = undefined;
  else stretch.current ??= {};
  const [lateStretch, setLateStretch] = useState<object>();
  useEffect(() => {
    const current = stretch.current;
    if (!current) return;
    const timer = setTimeout(
      () => setLateStretch(current),
      LATE_FRAME_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, [pending]);
  const late = stretch.current !== undefined && lateStretch === stretch.current;
  const frames = useContext(LateFramesContext);
  const [identity] = useState(() => ({}));
  const counted = late && shown;
  useLayoutEffect(() => {
    if (frames && counted) return frames.add(identity);
  }, [counted, frames, identity]);
  if (!late) return undefined;
  return kept ? "kept" : "empty";
}
