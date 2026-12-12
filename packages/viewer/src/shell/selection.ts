import {
  currentCatalogueEntries,
  resolveCatalogueSelection,
} from "../catalogue/entry_selection.js";
import type {
  ShellCatalogueReadModel,
  ShellCatalogueRoutedEntry,
} from "../catalogue/scoped_types.js";
import { isHistoricalSnapshotId } from "../catalogue/snapshot_identity.js";
import type { ViewerSelection } from "../host/types.js";
import type { FolderTitleLookup } from "../registry/folder_titles.js";

import { navEntryRow, navNodeVisible } from "./nav_model.js";
import type { NavSectionNode } from "./nav_tree.js";
import { shellContext } from "./projection.js";
import {
  parseSearchQuery,
  rowMatchesQuery,
  searchRow,
} from "./search_query.js";

export const defaultSelection: ViewerSelection = {
  screenPath: null,
  view: "all",
  viewport: "both",
  colorScheme: "light",
  search: "",
  tags: [],
};
/** A host selection that names no valid view of the catalogue. */
export class UnavailableSelectionError extends Error {
  constructor() {
    super("The requested catalogue selection is unavailable.");
    this.name = "UnavailableSelectionError";
  }
}
const selectionKeys = new Set([
  "screenPath",
  "snapshotId",
  "view",
  "viewport",
  "colorScheme",
  "search",
  "tags",
]);
/** Validate the values of a selection independently of the catalogue. */
export function readSelection(value: ViewerSelection): ViewerSelection {
  if (
    !value ||
    !Object.keys(value).every((key) => selectionKeys.has(key)) ||
    !(value.screenPath === null || typeof value.screenPath === "string") ||
    !(
      value.snapshotId === undefined ||
      (isHistoricalSnapshotId(value.snapshotId) && value.screenPath !== null)
    ) ||
    !["all", "changes"].includes(value.view) ||
    !["mobile", "desktop", "both"].includes(value.viewport) ||
    !["light", "dark"].includes(value.colorScheme) ||
    typeof value.search !== "string" ||
    !Array.isArray(value.tags) ||
    !value.tags.every(
      (tag: unknown) =>
        typeof tag === "string" && tag.trim() && !/\s/.test(tag.trim()),
    )
  )
    throw new UnavailableSelectionError();
  const query = parseSearchQuery(value.search);
  return {
    screenPath: value.screenPath,
    ...(value.snapshotId ? { snapshotId: value.snapshotId } : {}),
    view: value.view,
    viewport: value.viewport,
    colorScheme: value.colorScheme,
    search: query.freeText,
    tags: [
      ...new Set([
        ...value.tags.map((tag) => tag.trim().toLowerCase()),
        ...query.tags,
      ]),
    ],
  };
}

/** Normalize without mutating either the caller's object or tag array. */
export function normalizeSelection(
  model: ShellCatalogueReadModel,
  value: ViewerSelection,
): ViewerSelection {
  const selection = readSelection(value);
  const resolved =
    selection.screenPath !== null
      ? resolveCatalogueSelection(
          model,
          selection.screenPath,
          selection.snapshotId,
        )
      : undefined;
  if (selection.snapshotId !== undefined && !resolved)
    throw new UnavailableSelectionError();
  return resolved?.snapshotId
    ? { ...selection, snapshotId: resolved.snapshotId }
    : selection;
}

export function sameSelectedEntry(
  a: Pick<ViewerSelection, "screenPath" | "snapshotId">,
  b: Pick<ViewerSelection, "screenPath" | "snapshotId">,
): boolean {
  return a.screenPath === b.screenPath && a.snapshotId === b.snapshotId;
}

export function sameSelection(a: ViewerSelection, b: ViewerSelection): boolean {
  return (
    sameSelectedEntry(a, b) &&
    a.view === b.view &&
    a.viewport === b.viewport &&
    a.colorScheme === b.colorScheme &&
    sameQuery(a, b)
  );
}
/** Merge one public proposal and normalize route-owned entry identity. */
export function mergeSelection(
  model: ShellCatalogueReadModel,
  folderTitles: FolderTitleLookup,
  sections: readonly NavSectionNode[],
  current: ViewerSelection,
  partial: Partial<ViewerSelection>,
  keepSelectedEntry = false,
): ViewerSelection {
  const candidate: ViewerSelection = { ...current, ...partial };
  const screenSupplied = Object.hasOwn(partial, "screenPath");
  const snapshotSupplied = Object.hasOwn(partial, "snapshotId");
  if (
    (screenSupplied && !snapshotSupplied) ||
    (snapshotSupplied && partial.snapshotId === undefined)
  )
    delete candidate.snapshotId;
  const next =
    keepSelectedEntry && !screenSupplied && !snapshotSupplied
      ? readSelection(candidate)
      : normalizeSelection(model, candidate);
  return screenSupplied || snapshotSupplied
    ? revealSelection(model, folderTitles, sections, next)
    : next;
}
export function selectionQuery(value: ViewerSelection): string {
  return [value.search, ...value.tags.map((tag) => `tag:${tag}`)]
    .filter(Boolean)
    .join(" ");
}
export function routedEntries(
  model: ShellCatalogueReadModel,
): readonly ShellCatalogueRoutedEntry[] {
  return [
    ...currentCatalogueEntries(model),
    ...model.removedEntries.map(({ entry }) => entry),
  ];
}
/**
 * Route activation clears only constraints hiding its actual destination.
 * `folderTitles` names the folders at or above an entry, as the navigation
 * rows do, so a query that matches the destination's folder title is kept.
 * The destination's row in `sections`, a variant's parent's row, also stays
 * visible while one of its variants matches, so that query is kept too.
 * Changes stays on while that row is in Changes.
 */
export function revealSelection(
  model: ShellCatalogueReadModel,
  folderTitles: FolderTitleLookup,
  sections: readonly NavSectionNode[],
  value: ViewerSelection,
): ViewerSelection {
  const entry =
    typeof value.screenPath === "string"
      ? resolveCatalogueSelection(model, value.screenPath, value.snapshotId)
          ?.entry
      : undefined;
  if (!entry) return value;
  const row = value.snapshotId ? undefined : navEntryRow(sections, entry.path);
  const context = shellContext(model, value);
  // Changes stays on for a changed destination, and for one whose row Changes
  // shows, such as the unmodified parent of a changed variant.
  const view =
    value.view === "changes" &&
    !(entry.changes.status === "ready" && entry.changes.included) &&
    !(
      row !== undefined &&
      navNodeVisible(row, { view: "changes", search: "", tags: [] }, context)
    )
      ? "all"
      : value.view;
  const shown =
    rowMatchesQuery(
      { freeText: value.search, tags: value.tags },
      searchRow(entry, folderTitles(entry.path)),
    ) ||
    (row !== undefined &&
      navNodeVisible(
        row,
        { view, search: value.search, tags: value.tags },
        context,
      ));
  return {
    ...value,
    ...(shown ? {} : { search: "", tags: [] }),
    view,
  };
}

/** Compare the search and ordered tags without relying on array identity. */
export function sameQuery(
  a: Pick<ViewerSelection, "search" | "tags">,
  b: Pick<ViewerSelection, "search" | "tags">,
): boolean {
  return (
    a.search === b.search &&
    a.tags.length === b.tags.length &&
    a.tags.every((tag, index) => tag === b.tags[index])
  );
}
