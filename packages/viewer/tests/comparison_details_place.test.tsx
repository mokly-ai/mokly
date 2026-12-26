import assert from "node:assert/strict";
import { test } from "node:test";

import type { CatalogueReadModel } from "@mokly/model";

import { rawIndexFixture } from "./catalogue_reader_fixture.js";
import { embeddedMarkup } from "./presentation_v7_helpers.js";
import { standaloneMarkup } from "./shell_markup.js";

/**
 * The fixture's unmodified entries, each of which links an examined and
 * excluded stylesheet, so its detail carries evidence.
 */
const UNLISTED = [
  ["saved component view", "components/action/default"],
  ["document page", "guide"],
] as const;

/** Render one entry as an embedding host does, from the index alone. */
function embedded(index: CatalogueReadModel, screenPath: string): string {
  return embeddedMarkup({ index, defaultSelection: { screenPath } }).replaceAll(
    "<!-- -->",
    "",
  );
}
for (const [kind, id] of UNLISTED)
  test(`a ${kind} without a Changes section shows no comparison details`, () => {
    const path = `/view/${id}/`;
    for (const markup of [
      standaloneMarkup({ path }),
      standaloneMarkup({ details: [], path }),
      embedded(rawIndexFixture(), id),
    ]) {
      assert.match(markup, /mbk-inspect-head/);
      assert.doesNotMatch(markup, /Comparison details/);
    }
  });
