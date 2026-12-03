/**
 * The host's tab of the right panel, under the
 * [host tab](../../../../docs/protocol/mokly-viewer-api.md#host-tab) rules:
 * the panel lists it after Inspect and Changes, and the dock names it while
 * it is the current tab. The shell passes its content to the panel and
 * never reads it. A host's value names a tab of the panel: `inspect`,
 * `changes`, or the host tab's `id`. Any other value names Inspect.
 */

import { createContext, useContext } from "react";
import type { ReactNode } from "react";

import type { PanelStripTab } from "@mokly/ui/panel-tabs";

import type { ViewerHostTab, ViewerPanelTab } from "../host/types.js";

const HostTabContext = createContext<ViewerHostTab | undefined>(undefined);

/** Give the shell below the host's tab of the right panel. */
export function HostTabProvider({
  children,
  tab,
}: {
  children: ReactNode;
  /** The host's tab; absent for a panel without one. */
  tab?: ViewerHostTab | undefined;
}) {
  return <HostTabContext value={tab}>{children}</HostTabContext>;
}

/** The host's tab of the right panel, or nothing for a panel without one. */
export function useHostTab(): ViewerHostTab | undefined {
  return useContext(HostTabContext);
}

/**
 * The tab of the panel that a host's value names. The panel's own names
 * come first, and a value that names no tab names Inspect.
 */
export function panelTabOf(
  value: ViewerPanelTab,
  hostTab: ViewerHostTab | undefined,
): PanelStripTab {
  if (value === "inspect" || value === "changes") return value;
  return hostTab !== undefined && value === hostTab.id ? "host" : "inspect";
}

/** The host's value of a tab of the panel. */
export function panelTabValue(
  tab: PanelStripTab,
  hostTab: ViewerHostTab | undefined,
): ViewerPanelTab {
  return tab === "host" ? (hostTab?.id ?? "inspect") : tab;
}
