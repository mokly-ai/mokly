// Builds the Specs and Components sections from the one path tree.

import type { CatalogueStory } from "@mokly/model";

import type { ShellCatalogueRoutedEntry } from "../catalogue/scoped_types.js";
import {
  folderTitleLookup,
  type FolderTitleLookup,
} from "../registry/folder_titles.js";
import type {
  CatalogueHierarchy,
  HierarchyNode,
} from "../registry/hierarchy.js";

import {
  adoptedVariants,
  attachRemovedVariants,
} from "./nav_removed_variants.js";

/** A leaf navigation row linking to one viewable route. */
export interface NavLeafNode {
  hidden?: true;
  entryId: string;
  /**
   * The folder's own page, listed as the folder's first child row. A
   * document, page, or use case is labelled `Overview` when its title is also
   * the folder's title. A screen or component keeps its own title.
   */
  index?: true;
  /**
   * A retained baseline page or document: a flat Changes row. Like every
   * removed row, All and search hide it.
   */
  removedPage?: boolean;
  /**
   * A retained baseline variant placed under its surviving parent. Like every
   * removed row it is a Changes row: All hides it, Changes shows it.
   */
  removedVariant?: boolean;
  /**
   * Entry id of the current parent a retained baseline variant attaches to,
   * as the branch-point lookup resolved it from the variant's baseline parent.
   */
  parentId?: string;
  /** The branch-point path of an entry a move paired; Changes labels it Moved. */
  movedFrom?: string;
  entryKind: "component" | "document" | "screen" | "use-case" | "page";
  key: string;
  kind: "leaf";
  /** The text the row shows, which may differ from the entry's title. */
  label: string;
  /** The entry's own title, used by search and accessible names. */
  title: string;
  /**
   * The story that the entry's page renders, by its name, present only on an
   * entry of a stories file. Search matches the name.
   */
  story?: Pick<CatalogueStory, "name">;
  snapshotId?: string;
  /** Declared classification tags, present only when the entry has them. */
  tags?: readonly string[];
  /**
   * Titles of the folders at or above the entry's path, outermost first,
   * present only when there are any. Search matches them, so a folder whose
   * title matches shows every row below it.
   */
  folderTitles?: readonly string[];
  /**
   * Entries this row discloses as variants, in manifest order. Present only
   * on a screen or component parent; a variant never owns variants itself.
   */
  variants?: readonly NavLeafNode[];
}

/** A collapsible navigation group with no destination of its own. */
export interface NavGroupNode {
  hidden?: true;
  children: readonly NavNode[];
  key: string;
  kind: "group";
  label: string;
}

/** One rendered navigation node. */
export type NavNode = NavGroupNode | NavLeafNode;

/** One top-level catalogue section: components, or every other kind. */
export interface NavSectionNode {
  children: readonly NavNode[];
  id: "components" | "specs";
  key: "section:components" | "section:specs";
  label: "Components" | "Specs";
}

/** The folder a node is listed in, used to recognise the folder's own page. */
interface NavFolderContext {
  path: string;
  title: string;
}

/** Shared lookups for projecting one hierarchy into rows. */
interface NavProjection {
  titles: FolderTitleLookup;
}

/** Project the one path tree into the Specs and Components sections. */
export function buildNavSections(
  hierarchy: CatalogueHierarchy<ShellCatalogueRoutedEntry>,
  additionalLeaves: readonly NavLeafNode[] = [],
): NavSectionNode[] {
  const adopted = adoptedVariants(hierarchy, additionalLeaves);
  const attached = new Set<NavLeafNode>();
  const projection: NavProjection = {
    titles: folderTitleLookup(hierarchy),
  };
  const tree = {
    specs: attachRemovedVariants(
      hierarchy.roots.specs.map((node) => structuredNode(node, projection)),
      adopted,
      attached,
    ),
    components: attachRemovedVariants(
      hierarchy.roots.components.map((node) =>
        structuredNode(node, projection),
      ),
      adopted,
      attached,
    ),
  };
  const flat = additionalLeaves.filter((leaf) => !attached.has(leaf));
  return (["specs", "components"] as const).flatMap((id) => {
    const current = tree[id];
    const additional = flat.filter((leaf) =>
      id === "components"
        ? leaf.entryKind === "component"
        : leaf.entryKind !== "component",
    );
    const children = [...current, ...additional];
    if (children.length === 0) return [];
    return [
      id === "specs"
        ? { children, id, key: "section:specs", label: "Specs" }
        : {
            children,
            id,
            key: "section:components",
            label: "Components",
          },
    ];
  });
}

/** One entry row, with the variants it represents. */
function leafNode(
  entry: ShellCatalogueRoutedEntry,
  titles: FolderTitleLookup,
  variants: readonly NavLeafNode[] = [],
): NavLeafNode {
  const folderTitles = titles(entry.path);
  return {
    entryId: entry.path,
    entryKind: entry.kind,
    key: `entry:${entry.path}`,
    kind: "leaf",
    label: entry.title,
    title: entry.title,
    ...(entry.kind === "component" && entry.story
      ? { story: { name: entry.story.name } }
      : {}),
    ...(entry.tags.length > 0 ? { tags: [...entry.tags] } : {}),
    ...(folderTitles.length > 0 ? { folderTitles } : {}),
    ...(variants.length > 0 ? { variants } : {}),
  };
}

/**
 * Project one tree node. A folder stays a folder row, and its own page, of any
 * kind, is its first child row. An entry row represents its variants. A
 * hidden folder hides every row below it, variants included.
 */
function structuredNode(
  node: HierarchyNode<ShellCatalogueRoutedEntry>,
  projection: NavProjection,
  inheritedHidden = false,
  folder?: NavFolderContext,
): NavNode {
  if (node.kind === "entry") {
    const visibility = inheritedHidden ? { hidden: true as const } : {};
    const entry = node.entry;
    const variants = (node.children ?? []).map((child) => ({
      ...leafNode(child.entry, projection.titles),
      ...visibility,
    }));
    const leaf = {
      ...leafNode(entry, projection.titles, variants),
      ...visibility,
    };
    if (folder?.path !== entry.path) return leaf;
    const visual = entry.kind === "screen" || entry.kind === "component";
    return {
      ...leaf,
      index: true,
      label: !visual && entry.title === folder.title ? "Overview" : entry.title,
    };
  }
  const hidden = inheritedHidden || node.hidden === true;
  return {
    ...(hidden ? { hidden: true as const } : {}),
    children: node.children.map((child) =>
      structuredNode(child, projection, hidden, {
        path: node.path,
        title: node.label,
      }),
    ),
    key: `folder:${node.key}`,
    kind: "group",
    label: node.label,
  };
}
