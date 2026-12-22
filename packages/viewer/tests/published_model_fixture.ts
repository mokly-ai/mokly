/** Published catalogues assembled from entry records, whose details never arrive. */

import type {
  CatalogueComponent,
  CatalogueDocument,
  CatalogueNode,
  CataloguePage,
  CatalogueScreen,
  CatalogueUseCase,
  RemovedEntry,
} from "@mokly/model";

import { readCatalogueIndex } from "../src/catalogue/index_reader.js";
import type { ShellCatalogueReadModel } from "../src/catalogue/scoped_types.js";
import { shellCatalogueModel } from "../src/catalogue/shell_model.js";
import { createCatalogue, type Catalogue } from "../src/shell/catalogue.js";

import { heldFiles, rawIndexFixture } from "./catalogue_reader_fixture.js";

/** The entries, removed entries, and tree of one published index. */
export interface PublishedEntries {
  components?: readonly CatalogueComponent[];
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
  return shellCatalogueModel(readCatalogueIndex(raw), heldFiles([]));
}

/** The shell catalogue that a delivery builds from those published entries. */
export function publishedCatalogue(input: PublishedEntries): Catalogue {
  return createCatalogue(publishedModel(input));
}
