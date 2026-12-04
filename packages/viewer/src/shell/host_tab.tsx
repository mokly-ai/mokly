/**
 * The host's tab of the right panel, under the
 * [host tab](../../../../docs/protocol/mokly-viewer-api.md#host-tab) rules:
 * the panel lists it after Inspect and Changes, and the dock names it while
 * it is the current tab. The shell passes its content to the panel and
 * never reads it. A host's value names a tab of the panel: `inspect`,
 * `changes`, or `host`. Any other value names Inspect.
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
 * The tab of the panel that a host's value names. A value that names no tab,
 * such as one from a host without types, names Inspect.
 */
export function panelTabOf(value: ViewerPanelTab): PanelStripTab {
  return value === "changes" || value === "host" ? value : "inspect";
}
