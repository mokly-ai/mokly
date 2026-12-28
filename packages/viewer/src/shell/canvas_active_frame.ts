/**
 * The active frame of the canvas, under the
 * [active frame contract](../../../../docs/protocol/mokly-shell-canvas-active-frame.md).
 * Only the active frame takes the plain wheel as its own scroll. Every other
 * frame forwards it, so the wheel over it pans the canvas. A press in a
 * frame's document, or a move into it by Tab, activates the frame. A click
 * on the empty canvas, the canvas's Escape, a change between the compact
 * and the wide layout, and a move to another entry end it. The canvas's
 * Escape first asks its owner, such as a workspace's canvas selection, what
 * the Escape does: an Escape that steps the selection up keeps the frame
 * active. In the compact layout, and on a canvas that holds one document
 * fixed, every frame is active. While one frame is active, every other frame
 * dims.
 */

import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import { useOwnedState } from "./entry_owner.js";
import { useOptionalShellFrameRegistry } from "./frame_registry.js";
import { useShellKeyAction } from "./shell_key_bindings.js";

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
  /**
   * Whether the frame of `key` dims: while another frame is active and
   * shown. No frame dims while no frame is active, while the active frame is
   * hidden, such as by the Frames filter, nor in the compact layout or on
   * a fixed canvas, where every frame is active. The frames that share the
   * active key, such as both versions of one comparison frame, stay clear.
   */
  dimmed(key: string): boolean;
  /**
   * Record that a frame of `key` shows on the canvas until the returned
   * function runs. A hidden frame, which the section keeps mounted, does not
   * show.
   */
  show(key: string): () => void;
}

/** The active frame of the canvas that holds a frame, if any. */
export const CanvasActiveFrameContext = createContext<
  CanvasActiveFrame | undefined
>(undefined);

/** The count of the shown frames of each key, after `change` for `key`. */
function count(
  shown: ReadonlyMap<string, number>,
  key: string,
  change: 1 | -1,
): ReadonlyMap<string, number> {
  const next = new Map(shown);
  const frames = (next.get(key) ?? 0) + change;
  if (frames > 0) next.set(key, frames);
  else next.delete(key);
  return next;
}

/**
 * The active frame of one canvas that shows the entry of `path`, and `end`,
 * which ends it, such as for a click on the empty canvas. The active frame
 * belongs to its entry: frames of another entry can share its key, such as
 * the one reading frame of each page, and none of them is active. A move to
 * another entry ends it, so a return to the first entry finds no active
 * frame.
 * `onEscape` hears each Escape of the canvas first, in the same listener, and
 * returns whether that Escape keeps the active frame, as a step up of the
 * selection does; without it, each Escape ends the active frame.
 */
export function useCanvasActiveFrame(
  everyActive: boolean,
  path: string,
  onEscape?: (() => boolean) | undefined,
): {
  context: CanvasActiveFrame;
  end: () => void;
} {
  // The active key belongs to the entry: a move to another entry drops it
  // in the render of the move, so a return to the entry finds none.
  const [current, setCurrent] = useOwnedState<string | null>(path, null);
  // The keys of the frames that the canvas shows, with the count of each, as
  // the panes of Side by side share one key.
  const [shown, setShown] = useState<ReadonlyMap<string, number>>(
    () => new Map(),
  );
  const show = useCallback((key: string) => {
    setShown((old) => count(old, key, 1));
    return () => setShown((old) => count(old, key, -1));
  }, []);
  const end = useCallback(() => setCurrent(null), [setCurrent]);
  // A new entry gives `activate` a new identity, so its selected frame
  // activates again. A frame that is active already keeps the state, so a
  // press in it renders nothing.
  const activate = useCallback((key: string) => setCurrent(key), [setCurrent]);
  const registry = useOptionalShellFrameRegistry();
  useShellKeyAction("escapeCanvas", () => {
    const inspection = registry?.inspection.getSnapshot().active?.kind;
    if (inspection === "workspace" || inspection === "pick") return;
    if (!onEscape?.()) end();
  });
  // A change between the compact and the wide layout ends the active frame.
  useEffect(() => end, [everyActive, end]);
  const context = useMemo(() => {
    // The key of the active frame of this entry, if any, in the wide layout.
    const key = !everyActive && current !== null ? current : undefined;
    const clear = key === undefined || !shown.has(key);
    return {
      active: (frame: string) => everyActive || key === frame,
      activate,
      dimmed: (frame: string) => !clear && key !== frame,
      show,
    };
  }, [activate, current, everyActive, show, shown]);
  return { context, end };
}
