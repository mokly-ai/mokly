/**
 * The right panel's visibility for a host: the panel shows in the wide
 * layout while an entry's panel is mounted, and in the compact layout while
 * its sheet is open too. Each loaded generation tells the mounted viewer,
 * which reports each change to the host, also when a generation goes.
 */

import { useEffect, useRef } from "react";

import { useCanvasLayout } from "../shell/canvas_layout.js";
import { useShellStore } from "../shell/store_context.js";

/**
 * Tell the mounted viewer whether this generation's right panel shows, and
 * that it no longer shows once the generation unmounts.
 */
export function usePanelShownReport(report: (shown: boolean) => void): void {
  const store = useShellStore();
  const wide = useCanvasLayout();
  const mounted = store.state.panelShown !== undefined;
  const shown = mounted && (wide || store.state.sheet === "panel");
  const latest = useRef(report);
  latest.current = report;
  useEffect(() => latest.current(shown), [shown]);
  useEffect(() => () => latest.current(false), []);
}
