/** Deterministic shell-state initialization from a route and stored preferences. */

import { resolveCatalogueEntry } from "../catalogue/entry_selection.js";

import type { Catalogue } from "./catalogue.js";
import type { ShellContext } from "./context.js";
import { reconcileDisclosures } from "./disclosure_storage.js";
import { BOTH_SCHEMES } from "./frames_filter.js";
import {
  bindLiveSelection,
  resumedSelection,
  selectedEntry,
  withSelectedEntry,
} from "./live_selection.js";
import {
  catalogueNavSections,
  defaultDisclosures,
  disclosurePath,
} from "./nav_model.js";
import { routeScreenId, type ShellRoute } from "./routes.js";
import { defaultSelection } from "./selection.js";
import { withFilterSelection } from "./store_filters.js";
import type { EmbeddedShellEnvironment } from "./store_host.js";
import { hostRoute } from "./store_host_routes.js";
import { PANEL_WIDTH } from "./store_panel_width.js";
import {
  openDisclosures,
  type ShellInitialState,
  type ShellState,
} from "./store_state.js";
import type { ShellView } from "./views.js";

/** Construct the first state without reading ambient browser globals. */
export function createInitialShellState(
  catalogue: Catalogue,
  context: ShellContext,
  route: ShellRoute,
  initial: ShellInitialState | undefined,
): ShellState {
  const sections = catalogueNavSections(catalogue);
  const activeId = routeScreenId(route) ?? undefined;
  const defaults = defaultDisclosures(sections, activeId);
  const selection = {
    ...defaultSelection,
    screenPath: routeScreenId(route),
    ...(route.snapshot ? { snapshotId: route.snapshot } : {}),
    ...(route.viewport ? { viewport: route.viewport } : {}),
    // A route's `scheme` names the preview scheme; else the starting one.
    colorScheme:
      catalogue.hasDarkFragments &&
      (route.colorScheme ?? initial?.colorScheme) === "dark"
        ? ("dark" as const)
        : ("light" as const),
  };
  let disclosures = initial?.disclosures
    ? reconcileDisclosures(defaults, initial.disclosures, "default")
    : defaults;
  if (route.view.kind === "target")
    disclosures = openDisclosures(
      disclosures,
      disclosurePath(sections, route.view.target.entry.path),
    );
  return {
    announcement: "",
    changesStatus: context.changesStatus,
    comparisonIntent: route.comparison === "side",
    disclosures,
    filterBaseline: undefined,
    frames: BOTH_SCHEMES,
    inspectShare: initial?.inspectShare,
    navigationMaximum: initial?.navigationMaximum ?? 480,
    navigationWidth: initial?.navigationWidth,
    navScroll: 0,
    panelMaximum: initial?.panelMaximum ?? PANEL_WIDTH.maximum,
    panelWidth: initial?.panelWidth,
    panelShown: undefined,
    // A full page load opens the Browse tab, and Inspect when its route
    // names an instance, which Inspect shows in Selection.
    panelTab: route.instance ? "inspect" : "browse",
    query: "",
    searchOpen: false,
    revealedFolder: undefined,
    route,
    routeInstallation: 0,
    routeTraversal: false,
    selection,
    sheet: undefined,
    sheetExpanded: false,
    tagPickerIndex: 0,
    tagPickerOpen: false,
  };
}

/** Start an embedded shell from the host request or a retained live binding. */
export function initialShellState(
  catalogue: Catalogue,
  context: ShellContext,
  route: ShellRoute,
  initial: ShellInitialState | undefined,
  host: EmbeddedShellEnvironment | undefined,
): ShellState {
  if (host?.live) {
    const requested = host.selection;
    const resume = resumedSelection(requested, host.retained);
    const selection = resume
      ? withSelectedEntry(requested, resume.selection)
      : bindLiveSelection(catalogue, requested);
    const location = resume?.location;
    const hosted = {
      ...location,
      ...hostRoute(catalogue, selection, location?.fragment, true),
    };
    return {
      ...withFilterSelection(
        createInitialShellState(catalogue, context, hosted, initial),
        selection,
      ),
      liveSelectionRequest: selectedEntry(requested),
      ...(resume && {
        comparisonIntent: resume.comparison !== "current",
        resumedComparison: resume.comparison,
      }),
    };
  }
  const state = createInitialShellState(catalogue, context, route, initial);
  if (!host) return state;
  const hosted = hostRoute(catalogue, host.selection);
  return {
    ...withFilterSelection(state, host.selection),
    comparisonIntent: hosted.comparison === "side",
    route: hosted,
  };
}

/** The first route of a view resolved without a URL: no fragment or axes. */
export function viewRoute(
  catalogue: Catalogue,
  view: ShellView,
  snapshotId?: string,
): ShellRoute {
  const snapshot =
    snapshotId ??
    (view.kind === "target"
      ? resolveCatalogueEntry(catalogue.publicModel, {
          path: view.target.entry.path,
          kind: view.target.entry.kind,
        })?.snapshotId
      : undefined);
  return { view, ...(snapshot ? { snapshot } : {}) };
}
