import type { ViewerSelection } from "../host/types.js";

import type { Catalogue } from "./catalogue.js";
import type { ComparisonMode } from "./comparison_presentation.js";
import type { ShellRoute } from "./routes.js";
import { sameSelectedEntry } from "./selection.js";
import { hostRoute } from "./store_host_routes.js";

export type SelectedEntry = Pick<ViewerSelection, "screenPath" | "snapshotId">;
export type LiveRouteLocation = Pick<
  ShellRoute,
  "comparison" | "colorScheme" | "fragment" | "instance" | "viewport"
>;

/** The accepted selection and the route state a replaced Serve mount can resume. */
export interface LiveViewerResume {
  request: SelectedEntry;
  selection: ViewerSelection;
  location: LiveRouteLocation;
  comparison: ComparisonMode;
}

export function selectedEntry({
  screenPath,
  snapshotId,
}: SelectedEntry): SelectedEntry {
  return { screenPath, ...(snapshotId === undefined ? {} : { snapshotId }) };
}

/** Apply the requested axes and filters to the previously bound record. */
export function withSelectedEntry(
  selection: ViewerSelection,
  binding: SelectedEntry,
): ViewerSelection {
  const { screenPath: _path, snapshotId: _snapshot, ...axes } = selection;
  return { ...axes, ...selectedEntry(binding) };
}

/** A new path-only selection of a historical record binds to its exact snapshot. */
export function bindLiveSelection(
  catalogue: Catalogue,
  selection: ViewerSelection,
): ViewerSelection {
  const { snapshot } = hostRoute(catalogue, selection, undefined, true);
  return withSelectedEntry(selection, {
    screenPath: selection.screenPath,
    ...(snapshot ? { snapshotId: snapshot } : {}),
  });
}

export function liveRouteLocation({
  view: _view,
  snapshot: _snapshot,
  ...location
}: ShellRoute): LiveRouteLocation {
  return location;
}

export function resumedSelection(
  request: SelectedEntry,
  resume: LiveViewerResume | undefined,
): LiveViewerResume | undefined {
  return resume && sameSelectedEntry(request, resume.request)
    ? resume
    : undefined;
}
