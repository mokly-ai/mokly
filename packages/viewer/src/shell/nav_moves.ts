/**
 * Moved rows: the branch-point path each paired entry's row records, and how a
 * row reads under each filter. Changes labels a moved row `· Moved` in place of
 * the changed mark, edited or not, so the move reads as one entry at its new
 * place rather than a removal and an addition. All marks a moved row only when
 * its entry changed beyond the move.
 */

import type { BranchPointLookup } from "./catalogue_branch_point.js";
import { materialChangedEntries, type NavigationContext } from "./context.js";
import type { NavLeafNode, NavNode, NavSectionNode } from "./nav_tree.js";

/** Copy the sections with each paired entry's branch-point path on its row. */
export function withMovedRows(
  sections: readonly NavSectionNode[],
  lookup: Pick<BranchPointLookup, "previousPath">,
): NavSectionNode[] {
  const leaf = (node: NavLeafNode): NavLeafNode => {
    const movedFrom = node.key.startsWith("removed:")
      ? undefined
      : lookup.previousPath({ kind: node.entryKind, path: node.entryId });
    return {
      ...node,
      ...(movedFrom === undefined ? {} : { movedFrom }),
      ...(node.variants ? { variants: node.variants.map(leaf) } : {}),
    };
  };
  const row = (node: NavNode): NavNode =>
    node.kind === "group"
      ? { ...node, children: node.children.map(row) }
      : leaf(node);
  return sections.map((section) => ({
    ...section,
    children: section.children.map(row),
  }));
}

/** One entry as a row shows it: its path, its label, and its paired path. */
export interface PresentedEntry {
  entryId: string;
  label: string;
  movedFrom?: string | undefined;
}

/**
 * Whether an entry counts as changed under the selected filter. Changes
 * counts each entry it lists, a pure move included. All counts only a change
 * beyond a move.
 */
export function entryMarked(
  entry: PresentedEntry,
  changesFilter: boolean,
  context: NavigationContext,
): boolean {
  const material = changesFilter ? undefined : materialChangedEntries(context);
  return (
    context.changedEntries?.includes(entry.entryId) === true &&
    (material === undefined ||
      entry.movedFrom === undefined ||
      material.includes(entry.entryId))
  );
}

/**
 * The label and changed mark of one entry under the selected filter, for a
 * catalogue row and for a row of Inspect's Variants alike. Changes labels a
 * moved entry `· Moved` in place of the mark.
 */
export function entryPresentation(
  entry: PresentedEntry,
  changesFilter: boolean,
  context: NavigationContext,
): { changed: boolean; label: string } {
  const moved = changesFilter && entry.movedFrom !== undefined;
  return {
    changed: !moved && entryMarked(entry, changesFilter, context),
    label: moved ? `${entry.label} · Moved` : entry.label,
  };
}

/** The label and changed marks one row shows under the selected filter. */
export function navRowPresentation(
  node: NavLeafNode,
  changesFilter: boolean,
  context: NavigationContext,
): { changed: boolean; changedVariants: boolean; label: string } {
  const own = entryPresentation(node, changesFilter, context);
  const moved = changesFilter && node.movedFrom !== undefined;
  return {
    ...own,
    changedVariants:
      !moved &&
      (node.variants ?? []).some((variant) =>
        entryMarked(variant, changesFilter, context),
      ),
  };
}
