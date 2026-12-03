/** Entry metadata used by the shared path tree. */
export interface HierarchyEntry {
  path: string;
  kind: string;
  title: string;
  variantOf?: unknown;
}
/** A navigable entry, optionally containing its variants. */
export interface HierarchyLeaf<T extends HierarchyEntry> {
  entry: T;
  key: string;
  kind: "entry";
  label: string;
  /** The entry's variants in authored order. */
  children?: HierarchyLeaf<T>[];
}
/** A folder derived from descendants, with optional own page. */
export interface HierarchyFolder<T extends HierarchyEntry> {
  children: HierarchyNode<T>[];
  /** The folder's own page, which is also its first child. */
  index?: T;
  key: string;
  kind: "folder";
  label: string;
  path: string;
  hidden?: true;
}
export type HierarchyNode<T extends HierarchyEntry> =
  HierarchyFolder<T> | HierarchyLeaf<T>;
/** One tree with its projections for the Specs and Components sections. */
export interface CatalogueHierarchy<T extends HierarchyEntry> {
  ancestorsByPath: ReadonlyMap<string, readonly string[]>;
  byPath: ReadonlyMap<string, T>;
  tree: readonly HierarchyNode<T>[];
  roots: {
    specs: readonly HierarchyNode<T>[];
    components: readonly HierarchyNode<T>[];
  };
  variantsByPath: ReadonlyMap<string, readonly T[]>;
  variantParentByPath: ReadonlyMap<string, T>;
}

/**
 * Prune one shared tree by kind while retaining mixed-folder ancestry. Each
 * section keeps the tree's order of the children that it shows. A folder's
 * own page stays its first child, and keeps the folder's `index` only in its
 * own section. An entry and its variants share one kind.
 */
export function filterHierarchy<T extends HierarchyEntry>(
  nodes: readonly HierarchyNode<T>[],
  components: boolean,
): HierarchyNode<T>[] {
  return nodes.flatMap((node): HierarchyNode<T>[] => {
    if (node.kind === "entry")
      return (node.entry.kind === "component") === components ? [node] : [];
    const children = filterHierarchy(node.children, components);
    if (!children.length) return [];
    const { index, ...folder } = node;
    return [
      {
        ...folder,
        children,
        ...(index && (index.kind === "component") === components
          ? { index }
          : {}),
      },
    ];
  });
}
