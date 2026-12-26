/** React context boundary for one live Browse shell. */

import { createContext, useContext, useLayoutEffect, useRef } from "react";

import type { FrameNavigation } from "@mokly/frame";
import type { FramesToggleName } from "@mokly/ui/frames-filter";
import type { PanelStripTab } from "@mokly/ui/panel-tabs";

import type { ViewerSelection } from "../host/types.js";

import type { Catalogue } from "./catalogue.js";
import type { ShellContext } from "./context.js";
import type { NavSectionNode } from "./nav_tree.js";
import type { ShellBrowserActions } from "./store_browser_actions.js";
import type { ShellClickEvent } from "./store_browser_routes.js";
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
  navigateLink: ShellBrowserActions["navigateLink"];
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
  /** Open a frame's external link in a new tab, with no opener or referrer. */
  openExternal(url: string): void;
  persistNavigationWidth(value?: number): void;
  /** Keep Inspect's split for the origin, in a standalone shell. */
  persistInspectShare(value: number): void;
  /** Forget the chosen catalogue width, so the starting width applies. */
  resetNavigationWidth(): void;
  /** Forget Inspect's chosen split, so the starting share applies. */
  resetInspectShare(): void;
  /** Keep the right panel's width for the origin, in a standalone shell. */
  persistPanelWidth(value: number): void;
  /** Forget the right panel's chosen width, so the starting width applies. */
  resetPanelWidth(): void;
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
   * Select a tab of the right panel by a shell rule, such as Browse for an
   * entry without the selected tab. A host that names the tab keeps it.
   */
  setPanelTab(tab: PanelStripTab): void;
  /** Record the tab that the right panel shows, or none once it unmounts. */
  showPanelTab(tab: PanelStripTab | undefined): void;
  /** Open a sheet of the compact layout, which closes the other, or close it. */
  setSheet(sheet: ShellSheet | undefined): void;
  setSheetExpanded(expanded: boolean): void;
  setNavigationWidth(value: number): void;
  /** Show Inspect's split at a share of the panel's body, from 0 to 1. */
  setInspectShare(value: number): void;
  setNavigationMaximum(value: number): void;
  /** Show the right panel at a width, bounded by its range. */
  setPanelWidth(value: number): void;
  /** Bound the right panel's width to the shell's width. */
  setPanelMaximum(value: number): void;
  setNavScroll(value: number): void;
  /** Enter a search text, whose field then stays open while it is empty. */
  setSearch(value: string): void;
  /**
   * Show the catalogue's search field, in the compact layout in the
   * catalogue's sheet, or close it, which clears its query.
   */
  setSearchOpen(open: boolean): void;
  setTagPicker(open: boolean, index?: number): void;
  /** Settle the comparison intent of route installation `installation`. */
  settleComparisonIntent(installation: number): void;
  setView(value: "all" | "changes"): void;
  toggleTag(tag: string): void;
  linkRoute: ShellBrowserActions["linkRoute"];
  onShellClick(event: ShellClickEvent): void;
}

const ShellStoreContext = createContext<ShellStore | undefined>(undefined);

/** Read the store if the caller is in a routed shell. */
export function useOptionalShellStore(): ShellStore | undefined {
  return useContext(ShellStoreContext);
}

/** Provider primitive kept separate so standalone composition stays small. */
export const ShellStoreBoundary = ShellStoreContext.Provider;

/**
 * Read the store of the shell that renders this container. Every container
 * renders under `ShellStoreProvider`.
 */
export function useShellStore(): ShellStore {
  const store = useOptionalShellStore();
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
