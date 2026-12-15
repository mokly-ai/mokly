/** The right panel's width: its resize callbacks and its bounds. */

import { useMemo } from "react";

import type { FloatingPanelResize } from "@mokly/ui/floating-panel";

import { useStartingPanelWidth } from "./canvas_layout.js";
import { useShellRoot } from "./root_context.js";
import {
  useLatestShellStore,
  useShellStore,
  type ShellStore,
} from "./store_context.js";
import { PANEL_WIDTH } from "./store_panel_width.js";

/** The right panel's width: the chosen width, or the starting width, bounded. */
function panelWidth(store: ShellStore, starting: number): number {
  return Math.min(store.state.panelWidth ?? starting, store.state.panelMaximum);
}

/**
 * The resize of the right panel: the width that the reader chose, or else
 * the starting width of the shell's width, the bounds, and the callbacks of
 * the separator. A double click forgets the chosen width. A drag marks the
 * shell root, so the cursor and the frames of the whole root follow it. Only
 * an interactive store makes the panel resizable.
 */
export function useRightPanelResize(): FloatingPanelResize | undefined {
  const store = useShellStore();
  const latest = useLatestShellStore(store);
  const setResizing = useShellRoot()?.setResizing;
  const startingWidth = useStartingPanelWidth();
  const width = panelWidth(store, startingWidth);
  const maximum = store.state.panelMaximum;
  const { interactive } = store;
  return useMemo(
    () =>
      interactive
        ? {
            maximum,
            minimum: PANEL_WIDTH.minimum,
            onResizing: (resizing: boolean) =>
              setResizing?.(resizing ? "panel" : undefined),
            onWidth: (next: number) => latest.current.setPanelWidth(next),
            onWidthCommit: (next: number) =>
              latest.current.persistPanelWidth(next),
            onWidthReset: () => latest.current.resetPanelWidth(),
            startingWidth,
            width,
          }
        : undefined,
    [interactive, latest, maximum, setResizing, startingWidth, width],
  );
}

/**
 * The right panel's width that a root states for the panel and the canvas's
 * end inset; none without a script, where the stylesheet's starting width
 * applies.
 */
export function usePanelWidth(): number | undefined {
  const store = useShellStore();
  const starting = useStartingPanelWidth();
  return store.interactive ? panelWidth(store, starting) : undefined;
}
