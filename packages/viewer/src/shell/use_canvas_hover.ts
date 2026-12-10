/**
 * The hover outline of a canvas for its container to draw, from the reader
 * of `canvas_hover_reader.ts`: what a click at the pointer would select in
 * Inspect, or the element under the pointer during a host's element pick, on
 * one of the canvas's frames, with its name and its box; none where nothing
 * shows. The container passes the canvas's frames, its selection, the canvas
 * mode that its clicks read, the titles of the components, and what a press
 * of the Layers row under the pointer selects, which takes the place of the
 * frame's hover. The hook reads the layout itself, so the compact layout
 * draws no outline on any canvas.
 */

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useSyncExternalStore,
} from "react";

import type { CanvasHoverTarget } from "./canvas_hover.js";
import {
  CanvasHoverReader,
  type CanvasHoverOutline,
} from "./canvas_hover_reader.js";
import { useCanvasLayout } from "./canvas_layout.js";
import type { CanvasMode } from "./canvas_modes.js";
import type { CanvasSelected } from "./canvas_selection.js";
import {
  useOptionalShellFrameRegistry,
  type ShellFrameSession,
} from "./frame_registry.js";

export function useCanvasHover({
  mode,
  row,
  selected,
  sessions,
  titles,
}: {
  /** The canvas mode of the shown tab, which the canvas's clicks read. */
  mode: CanvasMode;
  /** What a press of the Layers row under the pointer selects, if any. */
  row?: CanvasHoverTarget | undefined;
  selected: CanvasSelected | undefined;
  /** The mounted session of each canvas frame, by the frame's key. */
  sessions: ReadonlyMap<string, ShellFrameSession>;
  /** The title of each component, by its path. */
  titles: ReadonlyMap<string, string>;
}): CanvasHoverOutline | undefined {
  const registry = useOptionalShellFrameRegistry();
  const wide = useCanvasLayout();
  const reader = useMemo(
    () => registry && new CanvasHoverReader(registry),
    [registry],
  );
  const subscribe = useCallback(
    (listener: () => void) => reader?.subscribe(listener) ?? (() => {}),
    [reader],
  );
  const snapshot = useCallback(() => reader?.snapshot(), [reader]);
  const outline = useSyncExternalStore(subscribe, snapshot, () => undefined);
  useEffect(() => reader?.connect(), [reader]);
  // Before the paint, so an outline that a new selection changes never
  // shows for one frame.
  useLayoutEffect(
    () => reader?.update({ mode, row, selected, sessions, titles, wide }),
    [mode, reader, row, selected, sessions, titles, wide],
  );
  return outline;
}
