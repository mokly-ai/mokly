/**
 * The sheets and the dock of the compact layout. The store holds which sheet
 * is open, one at a time, and whether it is expanded. The dock opens a sheet
 * and hides while one is open; a sheet's close control then returns focus to
 * the dock's control that opens it. `@mokly/ui/floating-panel` draws each
 * sheet and `@mokly/ui/canvas-dock` the dock, which names the tab that the
 * right panel shows, a host tab by its glyph and its label. The key sheet
 * shows over the shell while it is open.
 */

import { useLayoutEffect, useMemo, useRef } from "react";

import { CanvasDock, type CanvasDockHostTab } from "@mokly/ui/canvas-dock";
import type { FloatingPanelSheet } from "@mokly/ui/floating-panel";
import type { PanelStripTab } from "@mokly/ui/panel-tabs";

import {
  hostTabOf,
  hostTabSheetHeight,
  isShellTab,
  useHostTabs,
} from "./host_tab.js";
import { useNavigationWidth } from "./nav_resize.js";
import { usePanelWidth } from "./panel_resize.js";
import { useShellRoot, useShownCanvas } from "./root_context.js";
import {
  ShellKeySheet,
  useOpenKeySheet,
  useShellKeyHints,
} from "./shell_key_sheet.js";
import { useLatestShellStore, useShellStore } from "./store_context.js";
import type { ShellSheet } from "./store_state.js";

/**
 * The Canvas layout's parts of a root: the catalogue's sheet, the dock, the
 * catalogue's width, which the floating catalogue and the canvas's start
 * inset follow, and the right panel's width, which the panel and the
 * canvas's end inset follow.
 */
export function useCanvasLayoutParts() {
  const store = useShellStore();
  const elements = useShellRoot()?.elements;
  return {
    catalogueRef: elements?.cataloguePanel,
    catalogueSheet: useSheet("catalogue"),
    dock: (
      <>
        <ShellDock />
        <ShellKeySheet />
      </>
    ),
    drawerOpen: store.state.sheet === "catalogue",
    navigationWidth: useNavigationWidth(),
    panelWidth: usePanelWidth(),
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
 * its actions on the store. While the sheet is open on a host tab, the
 * sheet takes the height that the host asks for each time that height
 * starts to apply or changes: when the sheet opens on the tab, when the tab
 * becomes current in it, also from another host tab, and when the host
 * changes the value. Between those the reader's drag holds, and without a
 * value the sheet keeps its height.
 */
export function usePanelSheet(tab: PanelStripTab): FloatingPanelSheet {
  const sheet = useSheet("panel");
  const latest = useLatestShellStore(useShellStore());
  const asked = hostTabSheetHeight(tab, useHostTabs());
  const height = sheet.open ? asked : undefined;
  // The tab and the height that the sheet last took, so that a host tab
  // that becomes current gives its height even when it equals the last.
  const applied = useRef<{ height: typeof height; tab: PanelStripTab }>({
    height: undefined,
    tab,
  });
  // Before paint, so the sheet shows first at the height that it takes.
  useLayoutEffect(() => {
    const last = applied.current;
    if (last.height === height && last.tab === tab) return;
    applied.current = { height, tab };
    if (height === undefined) return;
    const expanded = height === "expanded";
    if (latest.current.state.sheetExpanded !== expanded)
      latest.current.setSheetExpanded(expanded);
  }, [height, latest, tab]);
  return sheet;
}

/** The command of the dock's Keyboard shortcuts button. */
const DOCK_KEYS = { keys: "keySheet" } as const;

/**
 * The dock: Catalogue, the tab that the right panel shows while an entry is
 * selected, and Fit and the Keyboard shortcuts button while the canvas holds
 * a section, also during a compare.
 * It hides while a sheet is open. A host tab names itself by its glyph and
 * its label while the host gives it, and Browse shows in its place
 * otherwise.
 */
function ShellDock() {
  const store = useShellStore();
  const latest = useLatestShellStore(store);
  const elements = useShellRoot()?.elements;
  const canvas = useShownCanvas()?.handle;
  const hidden = store.state.sheet !== undefined;
  const shown =
    store.state.route.view.kind === "target"
      ? store.state.panelShown
      : undefined;
  const host = hostTabOf(shown, useHostTabs());
  const hostTab = useMemo<CanvasDockHostTab | undefined>(
    () => host && { icon: host.icon, label: host.label },
    [host?.icon, host?.label],
  );
  const tab =
    shown === undefined || isShellTab(shown) ? shown : (hostTab ?? "browse");
  const keyHints = useShellKeyHints(DOCK_KEYS);
  const openKeys = useOpenKeySheet();
  return useMemo(
    () =>
      hidden ? null : (
        <CanvasDock
          catalogueRef={elements?.dock.ref("catalogue")}
          keyHints={keyHints}
          onCatalogue={() => latest.current.setSheet("catalogue")}
          onFit={canvas ? () => canvas.fit() : undefined}
          onKeys={canvas ? openKeys : undefined}
          onTab={() => latest.current.setSheet("panel")}
          tab={tab}
          tabRef={elements?.dock.ref("tab")}
        />
      ),
    [canvas, elements, hidden, keyHints, latest, openKeys, tab],
  );
}
