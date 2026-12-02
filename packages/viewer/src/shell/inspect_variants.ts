/**
 * The rows of Inspect's Variants list: the entry itself first, then its
 * saved variants. A screen's variant is a link that opens it, and the shown
 * one is checked. In a variant set, a saved variant's row is a link too: its
 * own page opens the set with that variant's frame selected. The set's own
 * example shares the set's page, so its row is a choice that selects its
 * Light frame. The row of the frame that holds the selection is checked. A
 * removed row links to its previous version.
 * The catalogue tree lists no variants, so this list marks and labels each
 * row under the tree's own rule: a changed row carries the change mark, a
 * removed row reads `{title} · Removed`, and under Changes a moved row reads
 * `{title} · Moved`.
 */

import type { InspectVariant } from "@mokly/ui/inspect-panel";

import type { ShellCatalogueRoutedEntry } from "../catalogue/scoped_types.js";
import { isComponentVariant } from "../catalogue/variants.js";
import { viewHref } from "../navigation/routes.js";

import type { Catalogue } from "./catalogue.js";
import { branchPoints } from "./catalogue_branch_point.js";
import type { NavigationContext } from "./context.js";
import { entryPresentation } from "./nav_moves.js";
import type { WorkspaceVariant } from "./workspace_data.js";

/** What the list's marks read: the change context and the selected filter. */
export interface VariantMarks {
  context: NavigationContext;
  /** Whether the Changes filter is selected. */
  changes: boolean;
}

/**
 * A row's label and changed mark, under the catalogue rows' rule: a removed
 * row names its state, and under Changes a moved row reads `· Moved`.
 */
function rowState(
  catalogue: Catalogue,
  entry: ShellCatalogueRoutedEntry,
  removed: boolean,
  marks: VariantMarks,
): { changed: boolean; label: string } {
  if (removed) return { changed: false, label: `${entry.title} · Removed` };
  const movedFrom = branchPoints(catalogue).previousPath({
    kind: entry.kind,
    path: entry.path,
  });
  return entryPresentation(
    { entryId: entry.path, label: entry.title, movedFrom },
    marks.changes,
    marks.context,
  );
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
  marks: VariantMarks,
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
    ...rowState(catalogue, row, rowRemoved, marks),
    current: row.path === entry.path,
    href: entryHref(catalogue, row),
    key: row.path,
    path: row.path,
  }));
}

/**
 * A variant set's rows: the component's own example, then each variant. The
 * own example's row chooses its frame, on every page of the set; each other
 * row links its variant's own page.
 */
export function setVariants(
  catalogue: Catalogue,
  rows: readonly WorkspaceVariant[],
  chosen: string | undefined,
  choose: (path: string) => void,
  marks: VariantMarks,
): InspectVariant[] {
  return rows.map(({ removed, value }) => ({
    ...rowState(catalogue, value, removed === true, marks),
    current: value.path === chosen,
    ...(!isComponentVariant(value) && removed !== true
      ? { onChoose: () => choose(value.path) }
      : { href: entryHref(catalogue, value) }),
    key: value.path,
    path: value.path,
  }));
}
