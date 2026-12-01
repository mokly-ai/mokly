import fs from "node:fs";

import { createElement, type ReactElement, type ReactNode } from "react";

import type { CatalogueReadModel } from "../../packages/model/dist/index.js";
import { detailKey } from "../../packages/viewer/dist/catalogue/detail_fences.js";
import { readEntryDetail } from "../../packages/viewer/dist/catalogue/detail_reader.js";
import {
  holdDetail,
  type HeldDetails,
} from "../../packages/viewer/dist/catalogue/held_details.js";
import { readCatalogueIndex } from "../../packages/viewer/dist/catalogue/index_reader.js";
import type { ShellCatalogueReadModel } from "../../packages/viewer/dist/catalogue/scoped_types.js";
import { shellCatalogueModel } from "../../packages/viewer/dist/catalogue/shell_model.js";
import { createCatalogue } from "../../packages/viewer/dist/shell/catalogue.js";
import { shellContext } from "../../packages/viewer/dist/shell/projection.js";
import { routeFromUrl } from "../../packages/viewer/dist/shell/routes.js";
import { defaultSelection } from "../../packages/viewer/dist/shell/selection.js";
import { ShellStoreProvider } from "../../packages/viewer/dist/shell/store.js";
import { createInitialShellState } from "../../packages/viewer/dist/shell/store_initial.js";
import type {
  ShellInitialState,
  ShellState,
} from "../../packages/viewer/dist/shell/store_state.js";

function fixtureJson(name: string): unknown {
  return JSON.parse(
    fs.readFileSync(
      new URL(`../../docs/protocol/fixtures/${name}`, import.meta.url),
      "utf8",
    ),
  );
}

const index = readCatalogueIndex(fixtureJson("catalogue.json"));
const detailFixtures = fixtureJson("entry-details.json") as {
  current: Record<string, unknown>;
  removed: Record<string, unknown>;
};
const details: HeldDetails = new Map([
  ...Object.entries(detailFixtures.current).map(([path, raw]) => {
    const request = { path };
    return [
      detailKey(request),
      holdDetail(request, readEntryDetail(raw)),
    ] as const;
  }),
  ...Object.entries(detailFixtures.removed).map(([snapshotId, raw]) => {
    const file = readEntryDetail(raw);
    const request = { path: file.path, snapshotId };
    return [detailKey(request), holdDetail(request, file)] as const;
  }),
]);

/** Return an isolated copy of the validated catalogue index fixture. */
function indexModel(): CatalogueReadModel {
  return structuredClone(index);
}

/**
 * Return an isolated copy of the shell's working model: the index fixture
 * with every validated entry detail fixture held.
 */
export function catalogueModel(): ShellCatalogueReadModel {
  return shellCatalogueModel(indexModel(), structuredClone(details));
}

/** Initialize the React shell state for one fixture route. */
export function fixtureShellState({
  href = "https://example.test/view/product/browse/home/",
  initial,
  model = catalogueModel(),
}: {
  href?: string;
  initial?: ShellInitialState;
  model?: ShellCatalogueReadModel;
} = {}): ShellState {
  const catalogue = createCatalogue(model);
  const route = routeFromUrl(catalogue, new URL(href));
  const screenPath =
    route.view.kind === "target" ? route.view.target.entry.path : null;
  const context = shellContext(model, { ...defaultSelection, screenPath });
  return createInitialShellState(catalogue, context, route, initial);
}

/**
 * Wrap containers in the store of a non-interactive shell over the index
 * fixture, as every mounted shell supplies one. On the home route, Details
 * stay closed, both viewports show, and previews use the Light scheme.
 */
export function inShellStore(children: ReactNode): ReactElement {
  return createElement(ShellStoreProvider, {
    context: { embedded: false },
    index: indexModel(),
    interactive: false,
    route: (catalogue) =>
      routeFromUrl(catalogue, new URL("https://example.test/")),
    children,
  });
}
