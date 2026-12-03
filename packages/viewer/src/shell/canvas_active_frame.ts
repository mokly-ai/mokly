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
  /**
   * Make the frame of `key` the active frame. The function keeps its
   * identity while the canvas shows the same entry, so a selected frame's
   * effect that calls it does not run again when another frame becomes
   * active.
   */
  activate(key: string): void;
}

/** The active frame of the canvas that holds a frame, if any. */
export const CanvasActiveFrameContext = createContext<
  CanvasActiveFrame | undefined
>(undefined);

/** The active frame, by the entry that the canvas showed and its key. */
interface ActiveKey {
  key: string;
  path: string;
}

/**
 * The active frame of one canvas that shows the entry of `path`, and `end`,
 * which ends it, such as for a click on the empty canvas. The active frame
 * belongs to its entry: frames of another entry can share its key, such as
 * the one reading frame of each page, and none of them is active.
 */
export function useCanvasActiveFrame(
  compact: boolean,
  path: string,
): {
  context: CanvasActiveFrame;
  end: () => void;
} {
  const [current, setCurrent] = useState<ActiveKey | null>(null);
  const end = useCallback(() => setCurrent(null), []);
  // A new entry gives `activate` a new identity, so its selected frame
  // activates again. A frame that is active already keeps the state, so a
  // press in it renders nothing.
  const activate = useCallback(
    (key: string) =>
      setCurrent((old) =>
        old?.key === key && old.path === path ? old : { key, path },
      ),
    [path],
  );
  useCanvasEscape(end);
  // A change between the compact and the wide layout ends the active frame.
  useEffect(() => end, [compact, end]);
  const context = useMemo(
    () => ({
      active: (key: string) =>
        compact || (current?.path === path && current.key === key),
      activate,
    }),
    [activate, compact, current, path],
  );
  return { context, end };
}
