/**
 * The right panel of the routed entry, and the panel of a view with no
 * entry. The entry's panel floats over the canvas's right edge, or opens as
 * the panel's sheet in the compact layout. Its head is the tab strip: Browse
 * always, Inspect where the entry has something to inspect, Changes where
 * the entry has it, and last the host's tabs that the host gives, in the
 * host's order. Its body shows the selected tab's content while the strip
 * stays. The store holds the selected tab, which survives in-shell
 * navigation to an entry that has it; once the shell knows that an entry
 * lacks the selected tab, Browse is selected. The panel tells the frame
 * registry which tab it shows, whose element reads and frame Inspect state
 * follow Inspect and each host tab, where a click selects as in Inspect, and
 * whose highlights only draw while the Browse tab shows. The left-edge
 * separator resizes the panel, and every tab, also a host tab, shares the
 * one width. With no entry, such as on the catalogue's home, the panel holds
 * the host's tabs alone, and none without them.
 */

import { useEffect, useLayoutEffect, type ReactNode } from "react";

import type { PanelStripTab, PanelTabItem } from "@mokly/ui/panel-tabs";

import type { ViewerHostTab } from "../host/types.js";

import { tabCanvasMode } from "./canvas_modes.js";
import { useOptionalShellFrameRegistry } from "./frame_registry.js";
import { hostTabOf, useHostTabs } from "./host_tab.js";
import { RightPanelFrame, type ShellPanelTab } from "./right_panel_frame.js";
import { useShellStore } from "./store_context.js";

const BROWSE: PanelTabItem<"browse"> = { id: "browse", label: "Browse" };
const INSPECT: PanelTabItem<"inspect"> = { id: "inspect", label: "Inspect" };
const CHANGES: PanelTabItem<"changes"> = { id: "changes", label: "Changes" };

/** The tabs that an entry has besides Browse, which every entry has. */
export interface EntryPanelTabs {
  changes: boolean;
  inspect: boolean;
}

/**
 * The tab that the panel shows: the store's, where the panel has it, and
 * Browse otherwise. The panel has each host tab that the host gives.
 */
function shownPanelTab(
  stored: PanelStripTab,
  offered: EntryPanelTabs,
  hostTabs: readonly ViewerHostTab[],
): PanelStripTab {
  if (stored === "inspect" || stored === "changes")
    return offered[stored] ? stored : "browse";
  return stored === "browse" || hostTabOf(stored, hostTabs) === undefined
    ? "browse"
    : stored;
}

/** The tab that the routed entry's panel shows, by the tabs that it has. */
export function useShownPanelTab(offered: EntryPanelTabs): PanelStripTab {
  const stored = useShellStore().state.panelTab;
  return shownPanelTab(stored, offered, useHostTabs());
}

export function EntryRightPanel({
  browse,
  changes,
  inspect,
  settled = true,
}: {
  /** The Browse tab's content: the entry itself. */
  browse: ReactNode;
  /** The Changes tab's content. Without it, the entry has no Changes tab. */
  changes?: ReactNode;
  /**
   * Inspect's content: the selection. Without it, the entry has no Inspect
   * tab, because Inspect would hold nothing.
   */
  inspect?: ReactNode;
  /**
   * Whether the shell knows yet which tabs the entry has, such as once its
   * comparison eligibility is known.
   */
  settled?: boolean | undefined;
}) {
  const store = useShellStore();
  const hostTabs = useHostTabs();
  const offered = {
    changes: changes !== undefined,
    inspect: inspect !== undefined,
  };
  const stored = store.state.panelTab;
  const tab = shownPanelTab(stored, offered, hostTabs);
  // Each host tab follows Inspect's canvas rules, so it reads elements too.
  const selecting = tabCanvasMode(tab, offered.inspect) === "inspect";
  const registry = useOptionalShellFrameRegistry();
  useLayoutEffect(() => {
    if (!registry) return;
    registry.elements.setDemand({ inspect: selecting });
    registry.inspection.highlightModes.showBrowse(tab === "browse");
    return () => {
      registry.elements.setDemand({ inspect: false });
      registry.inspection.highlightModes.showBrowse(false);
    };
  }, [registry, selecting, tab]);
  useEffect(() => {
    if (settled && stored !== tab) store.setPanelTab(tab);
  }, [settled, stored, tab]);
  const shellTabs: ShellPanelTab[] = [
    { item: BROWSE, content: browse },
    ...(offered.inspect ? [{ item: INSPECT, content: inspect }] : []),
    ...(offered.changes ? [{ item: CHANGES, content: changes }] : []),
  ];
  return <RightPanelFrame shellTabs={shellTabs} tab={tab} />;
}

/**
 * The right panel of a view with no entry, such as the catalogue's home or
 * a missing route: the host's tabs alone, and no panel without them. It
 * shows the stored tab where it is a host tab, and the first host tab
 * otherwise, which the store then keeps, so that a host hears the tab that
 * shows. When the host drops its last tab, the panel's sheet closes.
 */
export function HostRightPanel() {
  const store = useShellStore();
  const hostTabs = useHostTabs();
  const stored = store.state.panelTab;
  const tab = hostTabOf(stored, hostTabs)?.id ?? hostTabs[0]?.id;
  useEffect(() => {
    if (tab !== undefined && stored !== tab) store.setPanelTab(tab);
  }, [stored, tab]);
  // Without a tab there is no panel, so its sheet closes and the dock shows.
  const sheetOpen = store.state.sheet === "panel";
  useLayoutEffect(() => {
    if (tab === undefined && sheetOpen) store.setSheet(undefined);
  }, [sheetOpen, tab]);
  return tab === undefined ? null : (
    <RightPanelFrame shellTabs={[]} tab={tab} />
  );
}
