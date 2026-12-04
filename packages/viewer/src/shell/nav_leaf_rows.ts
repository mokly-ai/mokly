/** The records of leaf rows. */

import type { NavigationLeaf } from "@mokly/ui/catalogue-tree";
import type { RowReader } from "@mokly/ui/row-readers";

import type { CatalogueReader } from "../host/types.js";
import { entryRoute, viewHref } from "../navigation/routes.js";

import type { NavigationContext } from "./context.js";
import { navNodeVisible, type NavigationSelection } from "./nav_model.js";
import { navRowPresentation } from "./nav_moves.js";
import type { NavLeafNode } from "./nav_tree.js";
import type { ShellState } from "./store_state.js";

/**
 * What the rows of one render read. The store's disclosures hold every
 * current key, because the store builds them from the same sections.
 */
export interface NavRowsSource {
  activeId: string | undefined;
  context: NavigationContext;
  /** Who reads which entry, in the order that the host gives. */
  readers?: readonly CatalogueReader[] | undefined;
  state: Pick<ShellState, "disclosures" | "filterBaseline"> & {
    selection: NavigationSelection;
  };
}

/** The open state of `key` from before search or Changes began to filter. */
export function filterOpen(
  state: NavRowsSource["state"],
  key: string,
): boolean | undefined {
  const baseline = state.filterBaseline;
  return baseline ? Boolean(baseline[key]) : undefined;
}

/**
 * The readers of an entry row: each person who reads its entry or one of its
 * variants, once, in the order of `readers`.
 */
function rowReaders(
  node: NavLeafNode,
  readers: readonly CatalogueReader[],
): RowReader[] | undefined {
  if (readers.length === 0) return undefined;
  const paths = new Set([
    node.entryId,
    ...(node.variants ?? []).map((variant) => variant.entryId),
  ]);
  const people = new Map<string, RowReader>();
  for (const { person, screenPath } of readers)
    if (paths.has(screenPath) && !people.has(person.id))
      people.set(person.id, {
        color: person.color,
        id: person.id,
        name: person.name,
      });
  return people.size > 0 ? [...people.values()] : undefined;
}

/**
 * An entry row. The tree lists no variants, so the row stands for them: it is
 * the current row while one of its variants is open, it carries their changed
 * mark and their readers, and it stays visible while one of them matches the
 * filters, such as a changed variant under Changes. Inspect's Variants list
 * opens them.
 */
export function navLeaf(
  node: NavLeafNode,
  depth: number,
  source: NavRowsSource,
): NavigationLeaf {
  const { activeId, context, readers = [], state } = source;
  const { changed, changedVariants, label } = navRowPresentation(
    node,
    state.selection.view === "changes",
    context,
  );
  const current =
    node.entryId === activeId ||
    (node.variants ?? []).some((variant) => variant.entryId === activeId);
  return {
    kind: "leaf",
    link: {
      changed,
      changedVariants,
      current,
      depth,
      entry: node.entryId,
      hidden: !navNodeVisible(node, state.selection, context),
      href: `${viewHref(node.entryId)}${
        node.snapshotId ? `?snapshot=${node.snapshotId}` : ""
      }`,
      index: node.index === true,
      key: node.key,
      kind: node.entryKind,
      label,
      readers: rowReaders(node, readers),
      removed: node.key.startsWith("removed:"),
      removedPage: node.removedPage === true,
      removedVariant: node.removedVariant === true,
      route: entryRoute(node.entryId),
      tags: node.tags ?? [],
    },
  };
}
