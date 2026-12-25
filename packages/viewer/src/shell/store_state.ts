/** Value state owned by one mounted shell. */

import type { ChangesStatus } from "@mokly/model";
import type { PanelStripTab } from "@mokly/ui/panel-tabs";

import type { ViewerSelection } from "../host/types.js";

import type { ComparisonMode } from "./comparison_presentation.js";
import type { FramesSchemes } from "./frames_filter.js";
import type { SelectedEntry } from "./live_selection.js";
import type { ShellRoute } from "./routes.js";

/** Stored browser preferences the standalone bundle reads before its first render. */
export interface ShellInitialState {
  colorScheme?: ViewerSelection["colorScheme"];
  disclosures?: Readonly<Record<string, boolean>>;
  inspectShare?: number;
  navigationMaximum?: number;
  navigationWidth?: number;
  panelMaximum?: number;
  panelWidth?: number;
}

/**
 * A sheet of the compact layout: the catalogue's, or the right panel's. One
 * sheet is open at a time.
 */
export type ShellSheet = "catalogue" | "panel";

/** Complete interaction state for one standalone shell mount. */
export interface ShellState {
  announcement: string;
  changesStatus: Exclude<ChangesStatus, "disabled"> | undefined;
  disclosures: Readonly<Record<string, boolean>>;
  filterBaseline: Readonly<Record<string, boolean>> | undefined;
  /**
   * The scheme toggles of the screens' Frames filter: the schemes that the
   * canvas shows. They stay the same across in-shell navigation. Its
   * viewport toggles show the selection's viewport.
   */
  frames: FramesSchemes;
  /** Advances when an embedded host commits a viewport from the Frames filter. */
  viewportFilterRevision?: number;
  /**
   * The share of the panel's body that the reader chose for Inspect's Layers
   * tree, from 0 to 1. Without it the tree takes its starting share.
   */
  inspectShare: number | undefined;
  navigationMaximum: number;
  navScroll: number;
  /**
   * The catalogue's width that the reader chose, in pixels. Without it the
   * catalogue takes its starting width.
   */
  navigationWidth: number | undefined;
  /** The widest right panel in the shell's width, in pixels. */
  panelMaximum: number;
  /**
   * The right panel's width that the reader chose, in pixels. Without it the
   * panel takes its starting width.
   */
  panelWidth: number | undefined;
  /**
   * The right panel's selected tab: Browse, Inspect, Changes, or the host's
   * tab. It survives in-shell navigation to an entry that has it. A route
   * that names an instance selects Inspect, and an honoured comparison intent
   * selects Changes.
   */
  panelTab: PanelStripTab;
  /**
   * The tab that the mounted right panel shows, which the dock names: the
   * selected tab where the entry has it, and Browse otherwise. It is unset
   * while no right panel shows.
   */
  panelShown: PanelStripTab | undefined;
  query: string;
  /**
   * The folder disclosure a breadcrumb last revealed, with the selection when
   * it was requested. Each request stores a fresh object so the tree focuses
   * that folder even when it repeats. The tree waits for the folder row to
   * show; a selection commit that leaves it hidden ends the wait.
   */
  revealedFolder: { key: string; selection: ViewerSelection } | undefined;
  route: ShellRoute;
  /**
   * Counts route installations: the first route, each navigation, and each
   * history step. A publication that rebinds the route keeps the count.
   */
  routeInstallation: number;
  /**
   * The installed route can come from a step through the browser's history:
   * Back or Forward in the standalone shell, or a route that the host of a
   * controlled viewer sets without the viewer's request, as at the host's
   * Back. The browser can then also restore an earlier document in a frame,
   * so a frame whose adapter cannot check its document takes a new element,
   * as `frame_source_hook.ts` says.
   */
  routeTraversal: boolean;
  /**
   * The installed route still holds its comparison intent, a shell-owned
   * link's request for Side by side. The routed workspace settles it once;
   * only a new route installation sets it again.
   */
  comparisonIntent: boolean;
  resumedComparison?: ComparisonMode;
  /** The request that set the live binding in `selection`. */
  liveSelectionRequest?: SelectedEntry;
  /**
   * The reader opened the search of the catalogue. Its field also shows while
   * the query filters the catalogue, as `searchShown` says.
   */
  searchOpen: boolean;
  selection: ViewerSelection;
  /** The sheet that the compact layout shows open, if any. */
  sheet: ShellSheet | undefined;
  /** Whether the open sheet takes its expanded height. */
  sheetExpanded: boolean;
  tagPickerIndex: number;
  tagPickerOpen: boolean;
}

/**
 * Whether the catalogue shows its search field: the reader opened it, or a
 * query filters the catalogue, so that no hidden query filters it.
 */
export function searchShown(
  state: Pick<ShellState, "query" | "searchOpen">,
): boolean {
  return state.searchOpen || state.query !== "";
}

/** Apply open values to a copy without mutating state supplied by React. */
export function openDisclosures(
  disclosures: Readonly<Record<string, boolean>>,
  keys: readonly string[],
): Record<string, boolean> {
  const next = { ...disclosures };
  for (const key of keys) next[key] = true;
  return next;
}
