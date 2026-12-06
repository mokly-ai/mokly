/** React context boundary for one live Browse shell. */

import { createContext, useContext, useLayoutEffect, useRef } from "react";

import type { FrameNavigation } from "@mokly/frame";
import type { FramesToggleName } from "@mokly/ui/frames-filter";
import type { PanelStripTab } from "@mokly/ui/panel-tabs";

import type { ViewerSelection } from "../host/types.js";

import type { Catalogue } from "./catalogue.js";
import type { ShellContext } from "./context.js";
import type { NavSectionNode } from "./nav_tree.js";
import type { ShellClickEvent, ShellKeyEvent } from "./store_browser_routes.js";
import type { ShellSheet, ShellState } from "./store_state.js";

/** State and actions consumed by shell-owned interactive components. */
export interface ShellStore {
  catalogue: Catalogue;
  context: ShellContext;
  interactive: boolean;
  sections: readonly NavSectionNode[];
  state: ShellState;
  collapseAll(): void;
  copy(text: string, announcement?: string): void;
  navigateFrame(href: string, navigation?: FrameNavigation): void;
  /**
   * Open another entry with the viewport and scheme that it shows, such as
   * the picked row of a variant set, as one selection change: an embedded
   * root proposes the entry and the axes together.
   */
  openEntry(
    path: string,
    axes: Partial<Pick<ViewerSelection, "colorScheme" | "viewport">>,
  ): void;
  openFrame(href: string, target: string): void;
  persistNavigationWidth(value?: number): void;
  /** Forget the chosen catalogue width, so the starting width applies. */
  resetNavigationWidth(): void;
  /**
   * Expand and focus one section's folder row without changing the content
   * area, clearing only the filters that would hide it.
   */
  revealFolder(section: NavSectionNode["id"], path: string): void;
  select(selection: Partial<ViewerSelection>): void;
  selectColorScheme(value: "dark" | "light"): void;
  setDisclosure(key: string, open: boolean): void;
  /**
   * Turn one toggle of the screens' Frames filter on or off, while its axis
   * keeps another toggle on. A scheme toggle stays with the shell. A
   * viewport toggle writes the selection's viewport, `both` while both are
   * on, as one selection change, so a controlled host hears a proposal.
   */
  toggleFrame(name: FramesToggleName, checked: boolean): void;
  /**
   * The reader chooses a tab of the right panel. A host that names the tab
   * hears the choice, and otherwise the shell selects the tab.
   */
  choosePanelTab(tab: PanelStripTab): void;
  /**
   * Select a tab of the right panel by a shell rule, such as Inspect for an
   * entry without Changes. A host that names the tab keeps it.
   */
  setPanelTab(tab: PanelStripTab): void;
  /**
   * The mounted right panel reports the tab that it shows and, once it knows
   * them, its tabs, or nothing when it unmounts, so the dock and a choice of
   * tab follow the panel.
   */
  showPanelTab(
    tab: PanelStripTab | undefined,
    tabs?: readonly PanelStripTab[] | undefined,
  ): void;
  /**
   * A host shows the right panel on a tab: the tab is chosen as the reader
   * chooses one, and in the compact layout the panel's sheet opens while an
   * entry's panel is mounted.
   */
  showPanel(tab: PanelStripTab): void;
  /** Open a sheet of the compact layout, which closes the other, or close it. */
  setSheet(sheet: ShellSheet | undefined): void;
  setSheetExpanded(expanded: boolean): void;
  setNavigationWidth(value: number): void;
  setNavigationMaximum(value: number): void;
  setNavScroll(value: number): void;
  setSearch(value: string): void;
  setTagPicker(open: boolean, index?: number): void;
  /** Settle the comparison intent of route installation `installation`. */
  settleComparisonIntent(installation: number): void;
  setView(value: "all" | "changes"): void;
  toggleTag(tag: string): void;
  onShellClick(event: ShellClickEvent): void;
  onShellKeyDown(event: ShellKeyEvent): void;
}

const ShellStoreContext = createContext<ShellStore | undefined>(undefined);

/** Provider primitive kept separate so standalone composition stays small. */
export const ShellStoreBoundary = ShellStoreContext.Provider;

/**
 * Read the store of the shell that renders this container. Every container
 * renders under `ShellStoreProvider`.
 */
export function useShellStore(): ShellStore {
  const store = useContext(ShellStoreContext);
  if (!store) throw new Error("The shell store is unavailable.");
  return store;
}

/** Let stable event callbacks read the store of the latest committed render. */
export function useLatestShellStore(store: ShellStore) {
  const latest = useRef(store);
  useLayoutEffect(() => {
    latest.current = store;
  }, [store]);
  return latest;
}
