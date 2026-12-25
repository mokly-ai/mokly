/** The route-owned display transition shared by both shell roots. */

import type { Catalogue } from "./catalogue.js";
import { disclosurePath } from "./nav_model.js";
import type { NavSectionNode } from "./nav_tree.js";
import type { ShellRoute } from "./routes.js";
import { openDisclosures, type ShellState } from "./store_state.js";
import { viewTitle } from "./view_title.js";

export function installShellRoute(
  state: ShellState,
  route: ShellRoute,
  catalogue: Catalogue,
  sections: readonly NavSectionNode[],
  delivery: "embedded" | "standalone",
): ShellState {
  const path =
    route.view.kind === "target"
      ? disclosurePath(sections, route.view.target.entry.path)
      : [];
  const title =
    route.view.kind !== "target" && delivery === "embedded"
      ? "Mokly"
      : viewTitle(catalogue, route.view);
  // A navigation closes the catalogue's sheet, so the reader sees the
  // destination. The right panel's sheet stays open while an entry shows.
  const sheet =
    state.sheet === "panel" && route.view.kind === "target"
      ? state.sheet
      : undefined;
  const { resumedComparison: _resumed, ...previous } = state;
  return {
    ...previous,
    announcement: `Loaded ${title}`,
    comparisonIntent: route.comparison === "side",
    disclosures: openDisclosures(state.disclosures, path),
    // A route that names an instance selects Inspect, which shows the
    // instance in Selection. Any other route keeps the selected tab.
    ...(route.instance ? { panelTab: "inspect" as const } : {}),
    filterBaseline: state.filterBaseline
      ? openDisclosures(state.filterBaseline, path)
      : undefined,
    // A folder reveal that still waits belongs to the earlier route.
    revealedFolder: undefined,
    route,
    routeInstallation: state.routeInstallation + 1,
    sheet,
    sheetExpanded: sheet === undefined ? false : state.sheetExpanded,
    tagPickerOpen: false,
  };
}
