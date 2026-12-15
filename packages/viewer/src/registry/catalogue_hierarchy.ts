import type { CatalogueNode } from "@mokly/model";

import type { ShellCatalogueRoutedEntry } from "../catalogue/scoped_types.js";

import {
  filterHierarchy,
  type CatalogueHierarchy,
  type HierarchyLeaf,
  type HierarchyNode,
} from "./hierarchy.js";

type RoutedLeaf = HierarchyLeaf<ShellCatalogueRoutedEntry>;

/**
 * Retain the validated public tree's titles, order and hidden-folder flags.
 * An entry node holds only its variants, which share the entry's ancestry.
 */
export function catalogueHierarchy(
  entries: readonly ShellCatalogueRoutedEntry[],
  nodes: readonly CatalogueNode[],
): CatalogueHierarchy<ShellCatalogueRoutedEntry> {
  const byPath = new Map(entries.map((entry) => [entry.path, entry]));
  const variantsByPath = new Map<string, ShellCatalogueRoutedEntry[]>();
  const variantParentByPath = new Map<string, ShellCatalogueRoutedEntry>();
  for (const entry of entries) {
    if (!("variantOf" in entry) || entry.variantOf === undefined) continue;
    // A current variant's parent is a current entry of the same catalogue.
    const parent = byPath.get(entry.variantOf)!;
    const variants = variantsByPath.get(parent.path) ?? [];
    variants.push(entry);
    variantsByPath.set(parent.path, variants);
    variantParentByPath.set(entry.path, parent);
  }
  const ancestors = new Map<string, readonly string[]>();
  const leaf = (node: CatalogueNode, titles: readonly string[]): RoutedLeaf => {
    const entry = byPath.get(node.path)!;
    ancestors.set(entry.path, titles);
    return {
      kind: "entry",
      entry,
      key: entry.path,
      label: entry.title,
      ...(node.children
        ? { children: node.children.map((child) => leaf(child, titles)) }
        : {}),
    };
  };
  const convert = (
    node: CatalogueNode,
    titles: readonly string[],
  ): HierarchyNode<ShellCatalogueRoutedEntry> => {
    if (node.kind === "folder") {
      return {
        kind: "folder",
        ...(node.hidden ? { hidden: true } : {}),
        path: node.path,
        key: node.path,
        label: node.title,
        // A folder's own page is a current entry of the same catalogue.
        ...(node.index ? { index: byPath.get(node.index)! } : {}),
        children: node.children.map((child) =>
          convert(
            child,
            child.path === node.path ? titles : [...titles, node.title],
          ),
        ),
      };
    }
    return leaf(node, titles);
  };
  const tree = nodes.map((node) => convert(node, []));
  return {
    byPath,
    variantsByPath,
    variantParentByPath,
    ancestorsByPath: ancestors,
    tree,
    roots: {
      specs: filterHierarchy(tree, false),
      components: filterHierarchy(tree, true),
    },
  };
}
