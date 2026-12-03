// Breadcrumb trails derived from the one path tree.

import type { ShellCatalogueRoutedEntry } from "../catalogue/scoped_types.js";
import { viewHref } from "../navigation/routes.js";
import type {
  CatalogueHierarchy,
  HierarchyFolder,
  HierarchyNode,
} from "../registry/hierarchy.js";

import type { NavSectionNode } from "./nav_tree.js";

/** A folder row that a breadcrumb reveals in the navigation tree. */
export interface CrumbFolder {
  path: string;
  section: NavSectionNode["id"];
}

/**
 * One breadcrumb segment. A folder with its own page links to that page; a
 * folder without one reveals its row in the tree; anything else is text.
 */
export interface CatalogueCrumb {
  /** A viewable route this crumb links to. */
  href?: string;
  /** A folder without its own page that this crumb expands in the tree. */
  folder?: CrumbFolder;
  label: string;
}

/**
 * Derive the folder crumbs above a current entry. A variant's crumbs are its
 * parent's, because the variant is listed under that parent rather than in a
 * folder of its own. Hidden folders without their own page stay text, since
 * All and search never show their rows.
 */
export function structuredCrumbTrail(
  hierarchy: CatalogueHierarchy<ShellCatalogueRoutedEntry>,
  entryId: string,
): CatalogueCrumb[] {
  // The tree holds every current entry once, under one node for each title
  // above it, so each title names the node at the matching path prefix.
  const titles = hierarchy.ancestorsByPath.get(entryId)!;
  const owner = hierarchy.variantParentByPath.get(entryId)?.path ?? entryId;
  const segments = owner.split("/").slice(0, -1);
  const section =
    hierarchy.byPath.get(entryId)!.kind === "component"
      ? "components"
      : "specs";
  let nodes: readonly HierarchyNode<ShellCatalogueRoutedEntry>[] =
    hierarchy.tree;
  let hidden = false;
  return titles.map((label, index) => {
    const path = segments.slice(0, index + 1).join("/");
    // Every title above an entry names a folder, because an entry node holds
    // only its own variants.
    const node = nodes.find(
      (candidate): candidate is HierarchyFolder<ShellCatalogueRoutedEntry> =>
        candidate.kind === "folder" && candidate.key === path,
    )!;
    hidden ||= node.hidden === true;
    nodes = node.children;
    if (hierarchy.byPath.has(path)) return { href: viewHref(path), label };
    if (hidden) return { label };
    return { folder: { path, section }, label };
  });
}
