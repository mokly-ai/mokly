/**
 * The measurement that sizes a component frame. Each document of the frame is
 * measured once, when its session is ready and the canvas shows the frame. A
 * hidden frame loads its document too, but a document in a hidden frame has
 * no layout, so its measurement waits, without a timer or an observer, until
 * the canvas shows the frame. A size that arrives after the frame loaded
 * another document, or after the canvas hid it again, is dropped.
 */

import { useContext, useLayoutEffect, useRef, useState } from "react";

import type { MountedFrame } from "@mokly/frame";

import { CanvasFrameShownContext } from "./canvas_frame_shown.js";
import {
  measuredFrameSize,
  type CanvasFrameSize,
} from "./canvas_frame_size.js";
import type { FrameReadyListener } from "./frame_mount_hook.js";

/** A ready document that has no measurement yet. */
interface UnmeasuredDocument {
  /** Whether the canvas hid the frame when the document became ready. */
  hidden: boolean;
  mounted: MountedFrame;
  signal: AbortSignal;
}

/** Measure the documents of a component frame, if `onSize` hears of them. */
export function useFrameMeasure(
  onSize: ((size: CanvasFrameSize) => void) | undefined,
): {
  /** Hears of each document of the frame once its session is ready. */
  onReady: FrameReadyListener | undefined;
  /**
   * Whether the canvas shows a frame that loaded while it was hidden, and
   * whose size is not known yet, so the frame must not show another size.
   */
  unsized: boolean;
} {
  const shown = useContext(CanvasFrameShownContext);
  const [waiting, setWaiting] = useState<UnmeasuredDocument>();
  const latestSize = useRef(onSize);
  latestSize.current = onSize;
  useLayoutEffect(() => {
    if (!shown || !waiting) return;
    let ended = false;
    void measuredFrameSize(waiting.mounted).then((size) => {
      if (ended) return;
      if (!waiting.signal.aborted) latestSize.current?.(size);
      setWaiting((current) => (current === waiting ? undefined : current));
    });
    return () => {
      ended = true;
    };
  }, [shown, waiting]);
  return {
    onReady: onSize
      ? (mounted, signal) => setWaiting({ hidden: !shown, mounted, signal })
      : undefined,
    unsized: shown && waiting?.hidden === true,
  };
}
