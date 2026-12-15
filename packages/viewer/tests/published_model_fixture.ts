/** Published catalogues assembled from entry records and held family files. */

import type {
  CatalogueComponent,
  CatalogueDocument,
  CatalogueNode,
  CataloguePage,
  CatalogueRecord,
  CatalogueScreen,
  CatalogueUseCase,
  DetailMetadata,
  EntryDetail,
  RemovedCatalogueRecord,
  RemovedEntry,
} from "@mokly/model";

import { readCatalogueIndex } from "../src/catalogue/index_reader.js";
import type { ShellCatalogueReadModel } from "../src/catalogue/scoped_types.js";
import { shellCatalogueModel } from "../src/catalogue/shell_model.js";
import { createCatalogue, type Catalogue } from "../src/shell/catalogue.js";

import { heldFiles, rawIndexFixture } from "./catalogue_reader_fixture.js";
import {
  fixtureDetailFiles,
  type DecodedDetailFixtures,
} from "./detail_file_fixture.js";

/** The entries, removed entries, and tree of one published index. */
export interface PublishedEntries {
  components?: readonly CatalogueComponent[];
  relatedDocs?: Readonly<Record<string, string[]>>;
  documents?: readonly CatalogueDocument[];
  pages?: readonly CataloguePage[];
  removedEntries?: readonly RemovedEntry[];
  screens?: readonly CatalogueScreen[];
  tree: readonly CatalogueNode[];
  useCases?: readonly CatalogueUseCase[];
}

/**
 * The validated shell model of one index that holds only these entries,
 * removed entries, and tree, with Changes ready.
 */
export function publishedModel(
  input: PublishedEntries,
): ShellCatalogueReadModel {
  const raw = rawIndexFixture();
  raw.components = [...(input.components ?? [])];
  raw.documents = [...(input.documents ?? [])];
  raw.pages = [...(input.pages ?? [])];
  raw.screens = [...(input.screens ?? [])];
  raw.useCases = [...(input.useCases ?? [])];
  raw.removedEntries = [...(input.removedEntries ?? [])];
  raw.tree = [...input.tree];
  const details: DecodedDetailFixtures = { current: {}, removed: {} };
  const add = (
    entry: CatalogueRecord | RemovedCatalogueRecord,
    snapshotId?: string,
  ) => {
    const relatedDocs = input.relatedDocs?.[entry.path];
    if (relatedDocs === undefined) return;
    const metadata: DetailMetadata = { description: entry.title, relatedDocs };
    const detail: EntryDetail = {
      schemaVersion: 5,
      detailId: "detailId" in entry ? entry.detailId : "a".repeat(64),
      identity: raw.identity,
      ...(snapshotId ? {} : { revision: raw.revision }),
      entry: {
        path: entry.path,
        kind: entry.kind,
        ...(snapshotId ? { snapshotId } : {}),
      },
      details: metadata,
      views: [],
    };
    if (snapshotId === undefined) details.current[entry.path] = detail;
    else details.removed[snapshotId] = detail;
  };
  for (const entry of [
    ...raw.components,
    ...raw.documents,
    ...raw.pages,
    ...raw.screens,
    ...raw.useCases,
  ])
    add(entry);
  for (const entry of raw.removedEntries) add(entry.entry, entry.snapshotId);
  return shellCatalogueModel(
    readCatalogueIndex(raw),
    heldFiles(fixtureDetailFiles(raw, details)),
  );
}

/** The shell catalogue that a delivery builds from those published entries. */
export function publishedCatalogue(input: PublishedEntries): Catalogue {
  return createCatalogue(publishedModel(input));
}
