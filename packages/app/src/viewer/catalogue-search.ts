import type { CatalogueSearchEntry } from "@mokly/viewer";

/**
 * A stand-in for the catalogue's search in a native bundle, which never
 * mounts the DOM viewer and so never holds an index to search. The web
 * bundle takes `catalogue-search.web.ts`.
 */
export function catalogueSearch(
  _index: unknown,
  _query: string,
  _view?: "all" | "changes",
): CatalogueSearchEntry[] {
  return [];
}
