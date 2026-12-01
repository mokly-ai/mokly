/**
 * The rows of Inspect's Variants list: the entry itself first, then its
 * saved variants. A screen's variant is a link that opens it, and the shown
 * one is checked. A variant set's row is a choice that selects the row's
 * Light frame, and the row of the frame that holds the selection is
 * checked; a removed row has no frame, so it links to its previous version.
 * The catalogue tree lists no variants, so this list marks each changed row
 * and names each removed row `{title} · Removed`, as the tree names its
 * removed rows.
 */

import type { InspectVariant } from "@mokly/ui/inspect-panel";

import type { ShellCatalogueRoutedEntry } from "../catalogue/scoped_types.js";
import { viewHref } from "../navigation/routes.js";

import type { Catalogue } from "./catalogue.js";
import { branchPoints } from "./catalogue_branch_point.js";
import type { WorkspaceVariant } from "./workspace_data.js";

/** The entries that changed beyond a move, which the list marks. */
type ChangedPaths = readonly string[] | undefined;

/** A row's label and changed mark: a removed row names its state instead. */
function rowState(
  path: string,
  title: string,
  removed: boolean,
  changed: ChangedPaths,
): { changed: boolean; label: string } {
  return removed
    ? { changed: false, label: `${title} · Removed` }
    : { changed: changed?.includes(path) === true, label: title };
}

/** The address of an entry, with the snapshot of a removed one. */
function entryHref(
  catalogue: Catalogue,
  entry: ShellCatalogueRoutedEntry,
): string {
  const snapshot = catalogue.removedEntries.find(
    ({ entry: candidate }) => candidate.path === entry.path,
  )?.snapshotId;
  return `${viewHref(entry.path)}${snapshot ? `?snapshot=${snapshot}` : ""}`;
}

/**
 * A screen's rows: the screen that its variants belong to, then each current
 * variant, then each removed variant that the branch-point lookup attaches
 * to it, as a variant set lists its removed rows.
 */
export function screenVariants(
  catalogue: Catalogue,
  entry: ShellCatalogueRoutedEntry,
  changed: ChangedPaths,
): InspectVariant[] {
  const lookup = branchPoints(catalogue);
  const parent = lookup.parentOf(entry);
  const owner = parent && parent.source !== "title" ? parent.entry : entry;
  const removed = catalogue.removedEntries.some(
    ({ entry: candidate }) => candidate.path === owner.path,
  );
  const current = removed
    ? []
    : (catalogue.hierarchy.variantsByPath.get(owner.path) ?? []);
  const gone = lookup
    .removedVariants(owner)
    .map(({ entry: variant }) => variant);
  const rows = [
    { row: owner, removed },
    ...current.map((row) => ({ row, removed: false })),
    ...gone.map((row) => ({ row, removed: true })),
  ];
  return rows.map(({ row, removed: rowRemoved }) => ({
    ...rowState(row.path, row.title, rowRemoved, changed),
    current: row.path === entry.path,
    href: entryHref(catalogue, row),
    key: row.path,
    path: row.path,
  }));
}

/** A variant set's rows: the component's own example, then each variant. */
export function setVariants(
  catalogue: Catalogue,
  rows: readonly WorkspaceVariant[],
  chosen: string | undefined,
  choose: (path: string) => void,
  changed: ChangedPaths,
): InspectVariant[] {
  return rows.map(({ removed, value }) => ({
    ...rowState(value.path, value.title, removed === true, changed),
    current: value.path === chosen,
    ...(removed
      ? { href: entryHref(catalogue, value) }
      : { onChoose: () => choose(value.path) }),
    key: value.path,
    path: value.path,
  }));
}
