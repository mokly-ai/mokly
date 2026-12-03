/**
 * The right panel's visibility for a host: the panel shows in the wide
 * layout while an entry's panel is mounted, and in the compact layout while
 * its sheet is open too. The host hears each change, so a control of its own
 * can show whether the panel is in view.
 */

import { useEffect, useRef, type MutableRefObject } from "react";

import type { MoklyViewerProps } from "../host/types.js";
import { useCanvasLayout } from "../shell/canvas_layout.js";
import { useShellStore } from "../shell/store_context.js";

/** Report each change of whether the right panel shows. */
export function usePanelShownReport(
  callbacks: MutableRefObject<MoklyViewerProps>,
): void {
  const store = useShellStore();
  const wide = useCanvasLayout();
  const mounted = store.state.panelShown !== undefined;
  const shown = mounted && (wide || store.state.sheet === "panel");
  const reported = useRef(false);
  useEffect(() => {
    if (reported.current === shown) return;
    reported.current = shown;
    callbacks.current.onPanelShownChange?.(shown);
  }, [callbacks, shown]);
}
