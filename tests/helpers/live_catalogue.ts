import assert from "node:assert/strict";

import type { CatalogueReadModel } from "@mokly/model";

import { currentEntry } from "../../packages/viewer/src/catalogue/detail_fences.js";
import { readCatalogueIndex } from "../../packages/viewer/src/catalogue/index_reader.js";

import { readDetailEntry } from "./detail_files.js";
import { json } from "./static_changes.js";

export async function staticLiveIndex(root: string) {
  return readCatalogueIndex(await json(root, "mokly-viewer/index.json"));
}

export function liveMarkers(index: CatalogueReadModel, path: string) {
  const entry = currentEntry(index, path);
  assert.ok(entry && "views" in entry && entry.views.length > 0, path);
  return entry.views.map((view) => view.live);
}

export function detailWithoutLiveMarker(bytes: string) {
  assert.doesNotMatch(bytes, /"live":/u);
  return readDetailEntry(JSON.parse(bytes));
}
