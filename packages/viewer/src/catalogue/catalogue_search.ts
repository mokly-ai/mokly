/**
 * The catalogue's one search rule over a catalogue index, for a host that
 * lists the catalogue's entries itself, such as a command palette. It gives
 * the current entries that the shell's search keeps, in the order of the
 * catalogue's tree, with the same rule as the shell's search field.
 */

import type {
  CatalogueChanges,
  CatalogueNode,
  CatalogueReadModel,
  CatalogueStory,
} from "@mokly/model";

import {
  parseSearchQuery,
  rowMatchesQuery,
  searchRow,
} from "../shell/search_query.js";

/** The kinds of entry that the search lists. Pages are not listed. */
export type CatalogueSearchKind =
  "screen" | "component" | "use-case" | "document";

/** One current entry that a search keeps. */
export interface CatalogueSearchEntry {
  path: string;
  title: string;
  kind: CatalogueSearchKind;
  /** The parent's path, for a variant of a screen or a component. */
  variantOf?: string;
  /** Whether the entry's Changes include it. */
  changed: boolean;
}

/** The fields of one indexed entry that the search reads. */
interface Indexed {
  path: string;
  title: string;
  tags: readonly string[];
  variantOf?: string;
  story?: Pick<CatalogueStory, "name">;
  changes: CatalogueChanges;
}

/** Each current entry that the search can list, by its path. */
function indexedEntries(
  index: CatalogueReadModel,
): Map<string, { entry: Indexed; kind: CatalogueSearchKind }> {
  const entries = new Map<
    string,
    { entry: Indexed; kind: CatalogueSearchKind }
  >();
  const add = (kind: CatalogueSearchKind, list: readonly Indexed[]) => {
    for (const entry of list) entries.set(entry.path, { entry, kind });
  };
  add("screen", index.screens);
  add("component", index.components);
  add("use-case", index.useCases);
  add("document", index.documents);
  return entries;
}

/**
 * The current entries that `query` keeps, in the order of the catalogue's
 * tree, under the shell's search rule: every tag term on the entry itself,
 * and the free text in its path, title, story name or tags, or in the title
 * of a folder at or above it. Pages, removed entries and the entries below a
 * hidden folder are not listed. With `changes`, only the entries that the
 * Changes view keeps are listed, hidden folders included.
 */
export function catalogueSearch(
  index: CatalogueReadModel,
  query: string,
  view: "all" | "changes" = "all",
): CatalogueSearchEntry[] {
  const entries = indexedEntries(index);
  const parsed = parseSearchQuery(query);
  const found: CatalogueSearchEntry[] = [];
  const walk = (nodes: readonly CatalogueNode[], folders: string[]) => {
    for (const node of nodes) {
      if (node.kind === "folder") {
        // A hidden folder hides every row below it in All and search, and
        // Changes keeps them, as the shell's navigation does.
        if (node.hidden && view === "all") continue;
        walk(node.children, [...folders, node.title]);
        continue;
      }
      const indexed = entries.get(node.path);
      if (indexed) {
        const { entry, kind } = indexed;
        const changed =
          entry.changes.status === "ready" && entry.changes.included;
        const shown =
          (view === "all" || changed) &&
          rowMatchesQuery(parsed, searchRow(entry, folders));
        if (shown)
          found.push({
            path: entry.path,
            title: entry.title,
            kind,
            ...(entry.variantOf === undefined
              ? {}
              : { variantOf: entry.variantOf }),
            changed,
          });
      }
      if (node.children) walk(node.children, folders);
    }
  };
  walk(index.tree, []);
  return found;
}
