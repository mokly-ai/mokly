/**
 * The sheets and the dock of the compact layout. The store holds which sheet
 * is open, one at a time, and whether it is expanded. The dock opens a sheet
 * and hides while one is open; a sheet's close control then returns focus to
 * the dock's control that opens it. `@mokly/ui/floating-panel` draws each
 * sheet and `@mokly/ui/canvas-dock` the dock, which names the tab that the
 * right panel shows, the host's tab by the host's glyph and label.
 */

import { useLayoutEffect, useMemo, useRef } from "react";

import { CanvasDock, type CanvasDockHostTab } from "@mokly/ui/canvas-dock";
import type { FloatingPanelSheet } from "@mokly/ui/floating-panel";
import type { PanelStripTab } from "@mokly/ui/panel-tabs";

import { hostTabSheetHeight, useHostTab } from "./host_tab.js";
import { useNavigationWidth } from "./nav_resize.js";
import { useShellRoot, useShownCanvas } from "./root_context.js";
import { useLatestShellStore, useShellStore } from "./store_context.js";
import type { ShellSheet } from "./store_state.js";

/**
 * The Canvas layout's parts of a root: the catalogue's sheet, the dock, and
 * the catalogue's width, which the floating catalogue and the canvas's
 * start inset follow.
 */
export function useCanvasLayoutParts() {
  const store = useShellStore();
  return {
    catalogueSheet: useSheet("catalogue"),
    dock: <ShellDock />,
    drawerOpen: store.state.sheet === "catalogue",
    navigationWidth: useNavigationWidth(),
  };
}

/** The state of one sheet, and its actions on the store. */
function useSheet(sheet: ShellSheet): FloatingPanelSheet {
  const store = useShellStore();
  const elements = useShellRoot()?.elements;
  const open = store.state.sheet === sheet;
  return {
    expanded: open && store.state.sheetExpanded,
    onClose: () => {
      store.setSheet(undefined);
      // The dock shows again once the sheet closes, after this render.
      if (typeof requestAnimationFrame !== "function") return;
      requestAnimationFrame(() =>
        elements?.dock
          .ref(sheet === "catalogue" ? "catalogue" : "tab")
          .current?.focus(),
      );
    },
    onExpandedChange: (expanded) => store.setSheetExpanded(expanded),
    open,
  };
}

/**
 * The state of the right panel's sheet on `tab`, the panel's shown tab, and
 * its actions on the store. While the sheet is open on the host's tab, the
 * sheet takes the height that the host asks for each time that height
 * starts to apply or changes: when the sheet opens on the tab, when the tab
 * becomes current in it, and when the host changes the value. Between those
 * the reader's drag holds, and without a value the sheet keeps its height.
 */
export function usePanelSheet(tab: PanelStripTab): FloatingPanelSheet {
  const sheet = useSheet("panel");
  const latest = useLatestShellStore(useShellStore());
  const asked = hostTabSheetHeight(tab, useHostTab());
  const height = sheet.open ? asked : undefined;
  const applied = useRef<typeof height>(undefined);
  // Before paint, so the sheet shows first at the height that it takes.
  useLayoutEffect(() => {
    if (applied.current === height) return;
    applied.current = height;
    if (height === undefined) return;
    const expanded = height === "expanded";
    if (latest.current.state.sheetExpanded !== expanded)
      latest.current.setSheetExpanded(expanded);
  }, [height, latest]);
  return sheet;
}

/**
 * The dock: Catalogue, the tab that the right panel shows while an entry is
 * selected, and Fit while the canvas holds a section, also during a compare.
 * It hides while a sheet is open. The host's tab names itself while the host
 * gives it, and Browse shows in its place otherwise.
 */
function ShellDock() {
  const store = useShellStore();
  const latest = useLatestShellStore(store);
  const elements = useShellRoot()?.elements;
  const canvas = useShownCanvas()?.handle;
  const host = useHostTab();
  const hidden = store.state.sheet !== undefined;
  const shown =
    store.state.route.view.kind === "target"
      ? store.state.panelShown
      : undefined;
  const hostTab = useMemo<CanvasDockHostTab | undefined>(
    () => host && { icon: host.icon, label: host.label },
    [host?.icon, host?.label],
  );
  const tab = shown === "host" ? (hostTab ?? "browse") : shown;
  return useMemo(
    () =>
      hidden ? null : (
        <CanvasDock
          catalogueRef={elements?.dock.ref("catalogue")}
          onCatalogue={() => latest.current.setSheet("catalogue")}
          onFit={canvas ? () => canvas.fit() : undefined}
          onTab={() => latest.current.setSheet("panel")}
          tab={tab}
          tabRef={elements?.dock.ref("tab")}
        />
      ),
    [canvas, elements, hidden, latest, tab],
  );
}
