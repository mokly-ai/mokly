/** Changes-filter navigation shared by standalone and embedded shells. */

import { resolveCatalogueSelection } from "../catalogue/entry_selection.js";
import type { ViewerSelection } from "../host/types.js";

import type { Catalogue } from "./catalogue.js";
import type { ShellContext } from "./context.js";
import type { ShellElements } from "./root_context.js";
import type { ShellRoute } from "./routes.js";
import { workspaceData } from "./workspace_data.js";
import { workspaceEvidenceEntry } from "./workspace_entry.js";
import { selectedChangedViews } from "./workspace_views_data.js";

/** Apply the first-arrival view rules for a changed entry opened from Changes. */
export function changesActivation(
  catalogue: Catalogue,
  context: ShellContext,
  selection: ViewerSelection,
  route: ShellRoute,
): ShellRoute {
  if (
    selection.view !== "changes" ||
    !context.changedEntries ||
    route.view.kind !== "target"
  )
    return route;
  // A row opens its own entry. The tree lists no variants, so a parent whose
  // variants changed opens the parent, and Inspect marks the changed ones.
  const entry = route.view.target.entry;
  if (
    !context.changedEntries.includes(entry.path) ||
    selectionHasChangedRoute(catalogue, context, selection) ||
    route.viewport !== undefined ||
    route.colorScheme !== undefined ||
    (entry.kind !== "screen" && entry.kind !== "component")
  )
    return route;
  const data = workspaceData(catalogue, context, entry);
  const first = selectedChangedViews(
    workspaceEvidenceEntry(data),
    data.changedViews,
    data.variants.find(({ value }) => value.path === entry.path)?.value.path ??
      data.variants[0]?.value.path,
  )[0];
  return first
    ? { ...route, viewport: first.viewport, colorScheme: first.colorScheme }
    : route;
}

function selectionHasChangedRoute(
  catalogue: Catalogue,
  context: ShellContext,
  selection: ViewerSelection,
): boolean {
  const current = selection.screenPath
    ? resolveCatalogueSelection(
        catalogue.publicModel,
        selection.screenPath,
        selection.snapshotId,
      )?.entry
    : undefined;
  return current !== undefined
    ? context.changedEntries?.includes(current.path) === true
    : false;
}

/**
 * Whether a link is a Changes row: a catalogue row, or a variant in Inspect's
 * Variants list, because the catalogue lists no variants.
 */
export function changesRow(
  anchor: HTMLAnchorElement,
  elements: Pick<ShellElements, "navigation" | "variants"> | undefined,
): boolean {
  return (
    elements?.navigation.current?.contains(anchor) === true ||
    elements?.variants.current?.contains(anchor) === true
  );
}
