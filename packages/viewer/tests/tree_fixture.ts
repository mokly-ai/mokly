/** Generated records and explicit index trees for navigation unit tests. */

import type {
  CatalogueComponentVariant,
  CatalogueNode,
  EntryKind,
} from "@mokly/model";

import type {
  ShellCatalogueReadModel,
  ShellCatalogueRoutedEntry,
} from "../src/catalogue/scoped_types.js";
import { createCatalogue } from "../src/shell/catalogue.js";

import { rawIndexFixture } from "./catalogue_reader_fixture.js";
import {
  publishedComponent,
  publishedDocument,
  publishedPage,
  publishedScreen,
  publishedScreenVariant,
  publishedUseCase,
} from "./published_entries_fixture.js";

function publishedComponentVariant(
  path: string,
  title: string,
  variantOf: string,
): CatalogueComponentVariant {
  const { detailId: _detailId, ...component } = publishedComponent(path, title);
  return { ...component, variantOf };
}

/** Complete generated entry data, without held detail usage. */
export function treeRecord(
  path: string,
  kind: EntryKind = "page",
  title = path,
  extra: { variantOf?: string; tags?: string[] } = {},
): ShellCatalogueRoutedEntry {
  const omitted = { status: "omitted" } as const;
  const { variantOf, ...metadata } = extra;
  const record =
    kind === "screen"
      ? variantOf === undefined
        ? publishedScreen(path, title)
        : publishedScreenVariant(path, title, "unmodified", variantOf)
      : kind === "component"
        ? variantOf === undefined
          ? publishedComponent(path, title)
          : publishedComponentVariant(path, title, variantOf)
        : kind === "document"
          ? publishedDocument(path, title)
          : kind === "use-case"
            ? publishedUseCase(path, title, [])
            : publishedPage(path, title);
  const details = { ...record.details, ...omitted };
  if (record.kind === "screen" || record.kind === "component")
    return {
      ...record,
      ...metadata,
      details,
      props: omitted,
      views: record.views.map((view) => ({
        ...view,
        usage: omitted,
        documentKey: omitted,
      })),
    };
  if (record.kind === "page")
    return { ...record, ...metadata, details, documentKey: omitted };
  if (record.kind === "document")
    return { ...record, ...metadata, details, documentKeys: omitted };
  return { ...record, ...metadata, details };
}

export function entryNode(
  path: string,
  children?: CatalogueNode[],
  extra: { hidden?: true; order?: string[] } = {},
): CatalogueNode {
  return { kind: "entry", path, ...extra, ...(children ? { children } : {}) };
}

export function folderNode(
  path: string,
  title: string,
  children: CatalogueNode[],
  extra: { index?: string; hidden?: true; order?: string[] } = {},
): CatalogueNode {
  return { kind: "folder", path, title, children, ...extra };
}

/** Supply the index tree explicitly. This helper does not derive it from paths. */
export function treeModel(
  entries: readonly ShellCatalogueRoutedEntry[],
  tree: readonly CatalogueNode[],
  order?: readonly string[],
): ShellCatalogueReadModel {
  return {
    ...rawIndexFixture(),
    screens: entries.filter((entry) => entry.kind === "screen"),
    components: entries.filter((entry) => entry.kind === "component"),
    documents: entries.filter((entry) => entry.kind === "document"),
    pages: entries.filter((entry) => entry.kind === "page"),
    useCases: entries.filter((entry) => entry.kind === "use-case"),
    removedEntries: [],
    tree: [...tree],
    ...(order ? { treeOrder: [...order] } : {}),
    details: new Map(),
  };
}

export function treeHierarchy(
  entries: readonly ShellCatalogueRoutedEntry[],
  tree: readonly CatalogueNode[],
  order?: readonly string[],
) {
  return createCatalogue(treeModel(entries, tree, order)).hierarchy;
}
