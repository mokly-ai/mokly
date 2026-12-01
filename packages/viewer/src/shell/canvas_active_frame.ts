/**
 * The active frame of the canvas, under the
 * [canvas stage contract](../../../../docs/protocol/mokly-shell-canvas-stage.md#active-frame).
 * Only the active frame takes the plain wheel as its own scroll. Every other
 * frame forwards it, so the wheel over it pans the canvas. A press in a
 * frame's document, or a move into it by Tab, activates the frame. A click
 * on the empty canvas, the canvas's Escape and a change between the compact
 * and the wide layout end it. In the compact layout every frame is active.
 */

import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import { useCanvasEscape } from "./canvas_escape.js";

/** The canvas's active frame, for the frames of its section. */
export interface CanvasActiveFrame {
  /** Whether the frame of `key` is active. */
  active(key: string): boolean;
  /** Make the frame of `key` the active frame. */
  activate(key: string): void;
}

/** The active frame of the canvas that holds a frame, if any. */
export const CanvasActiveFrameContext = createContext<
  CanvasActiveFrame | undefined
>(undefined);

/**
 * The active frame of one canvas, and `end`, which ends it, such as for a
 * click on the empty canvas.
 */
export function useCanvasActiveFrame(compact: boolean): {
  context: CanvasActiveFrame;
  end: () => void;
} {
  const [key, setKey] = useState<string | null>(null);
  const end = useCallback(() => setKey(null), []);
  useCanvasEscape(end);
  // A change between the compact and the wide layout ends the active frame.
  useEffect(() => end, [compact, end]);
  const context = useMemo(
    () => ({
      active: (frame: string) => compact || frame === key,
      activate: (frame: string) => setKey(frame),
    }),
    [compact, key],
  );
  return { context, end };
}
