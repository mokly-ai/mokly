/**
 * The active frame of the canvas, under the
 * [active frame contract](../../../../docs/protocol/mokly-shell-canvas-active-frame.md).
 * Only the active frame takes the plain wheel as its own scroll. Every other
 * frame forwards it, so the wheel over it pans the canvas. A press in a
 * frame's document, or a move into it by Tab, activates the frame. A click
 * on the empty canvas, the canvas's Escape and a change between the compact
 * and the wide layout end it. The canvas's Escape first asks its owner, such
 * as a workspace's canvas selection, what the Escape does: an Escape that
 * steps the selection up keeps the frame active. In the compact layout every
 * frame is active.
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
 * `onEscape` hears each Escape of the canvas first, in the same listener, and
 * returns whether that Escape keeps the active frame, as a step up of the
 * selection does; without it, each Escape ends the active frame.
 */
export function useCanvasActiveFrame(
  compact: boolean,
  path: string,
  onEscape?: (() => boolean) | undefined,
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
  // One listener decides both, so the Escape's step and the active frame
  // read the same selection, whatever order the shell's listeners take.
  useCanvasEscape(() => {
    if (!onEscape?.()) end();
  });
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
