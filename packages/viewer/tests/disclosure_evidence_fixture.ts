/** Shell states and publications around a folder that a publication adds. */

import assert from "node:assert/strict";

import type { CatalogueNode, CatalogueReadModel } from "@mokly/model";

import { readCatalogueIndex } from "../src/catalogue/index_reader.js";
import type { Catalogue } from "../src/shell/catalogue.js";
import {
  initialSnapshot,
  shellStateWithCatalogue,
  withIndex,
  type ShellDataSnapshot,
} from "../src/shell/data_commit.js";
import { shellContext } from "../src/shell/projection.js";
import { routeFromUrl } from "../src/shell/routes.js";
import { defaultSelection } from "../src/shell/selection.js";
import { createInitialShellState } from "../src/shell/store_initial.js";
import type { ShellState } from "../src/shell/store_state.js";

import { indexFixture } from "./catalogue_reader_fixture.js";

/** Disclosure identity introduced only by the folder that a publication adds. */
export const folderKey = "folder:specs:extra";

/** The same folder added under Product, which the shell default closes. */
export const nestedFolderKey = "folder:specs:product/extra";

/** Valid public index without the Extra folder. */
export function baseModel(): CatalogueReadModel {
  return indexFixture((index) => {
    index.removedEntries = [];
  });
}

/**
 * Publish a new screen in a new Extra folder: at the top level, which the
 * shell default opens, or under Product, which it closes.
 */
export function withAddedFolder(
  model: CatalogueReadModel,
  revision: number,
  nested = false,
): CatalogueReadModel {
  const raw = structuredClone(model);
  const details = raw.screens.find(
    (entry) => entry.path === "product/browse/details",
  );
  assert.ok(details);
  const path = nested ? "product/extra" : "extra";
  const extra: CatalogueNode = {
    kind: "folder",
    path,
    title: "Extra",
    children: [{ kind: "entry", path: `${path}/item` }],
  };
  const tree = nested
    ? raw.tree.map((node) =>
        node.kind === "folder" && node.path === "product"
          ? { ...node, children: [...node.children, extra] }
          : node,
      )
    : [...raw.tree, extra];
  return readCatalogueIndex({
    ...raw,
    revision,
    tree,
    screens: [
      ...raw.screens,
      { ...structuredClone(details), path: `${path}/item`, title: "Item" },
    ],
  });
}

/** The same index content, published again at a later revision. */
export function republished(
  model: CatalogueReadModel,
  revision: number,
): CatalogueReadModel {
  return readCatalogueIndex({ ...structuredClone(model), revision });
}

/** The shell catalogue of an index before the shell holds any detail. */
export function shellCatalogue(model: CatalogueReadModel): Catalogue {
  return initialSnapshot(model).catalogue;
}

/**
 * Adopt a later publication as the shell's data store does: the snapshot
 * takes the new index, then the state rebinds to its catalogue.
 */
export function publish(
  snapshot: ShellDataSnapshot,
  state: ShellState,
  index: CatalogueReadModel,
): { snapshot: ShellDataSnapshot; state: ShellState } {
  const next = withIndex(snapshot, index, []);
  return {
    snapshot: next,
    state: shellStateWithCatalogue(state, next.catalogue),
  };
}

/** Initialize an isolated shell at either Home or the catalogue root. */
export function initialState(
  model: CatalogueReadModel,
  route: string,
): ShellState {
  const catalogue = shellCatalogue(model);
  const selected = route === "/" ? null : "product/browse/home";
  return createInitialShellState(
    catalogue,
    shellContext(catalogue.publicModel, {
      ...defaultSelection,
      screenPath: selected,
    }),
    routeFromUrl(catalogue, new URL(`https://example.test${route}`)),
    undefined,
  );
}
