import assert from "node:assert/strict";
import { test } from "node:test";

import type { CatalogueReadModel } from "@mokly/model";

import { examinedFiles } from "../../../tests/helpers/evidence_card_markup.js";

import { indexFixture, rawIndexFixture } from "./catalogue_reader_fixture.js";
import { embeddedMarkup } from "./presentation_v7_helpers.js";
import { standaloneMarkup } from "./shell_markup.js";

const OPENING =
  '<section class="mbk-comparison-evidence mbk-reset" data-workspace-evidence="">' +
  '<h3 class="mbk-reset">Comparison details</h3>';

/** The published fixture's screen that Changes lists, and its Details after the heading. */
const LISTED = {
  id: "product/browse/details",
  rest:
    '<p class="mbk-reset">The previous version is at <code class="mbk-code mbk-reset">product/details</code>, where it was before the move.</p>' +
    '<p class="mbk-reset">This stylesheet changed, but none of the changed styles apply to this screen.</p>' +
    examinedFiles("mockups/action.css") +
    '<p class="mbk-reset">No changes to this screen.</p>',
} as const;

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

/** The comparison details, or undefined when none render. */
const section = (markup: string) =>
  /<section class="mbk-comparison-evidence mbk-reset" data-(?:workspace|page)-evidence="">.*?<\/section>/.exec(
    markup,
  )?.[0];

/** The name of the version before on the Compared rail. */
const railBase = (markup: string) =>
  /Before<\/span> <span class="mbk-compared-name mbk-reset">(.*?)<\/span>/.exec(
    markup,
  )?.[1];

for (const [name, base, rail] of [
  [
    "with a base",
    "main",
    'Branch point on <code class="mbk-reset">main</code>',
  ],
  ["without a base", undefined, "Branch point"],
] as const)
  test(`a listed screen of an index ${name} names the branch point on its Compared rail alone`, () => {
    const edit = (model: CatalogueReadModel) => {
      if (base) model.base = base;
      else delete model.base;
    };
    const path = `/view/${LISTED.id}/`;
    const loaded = standaloneMarkup({ index: indexFixture(edit), path });
    assert.equal(railBase(loaded), rail);
    assert.equal(section(loaded), `${OPENING}${LISTED.rest}</section>`);
    // The rail reads the index, so it names the base before the detail arrives.
    const temporary = standaloneMarkup({
      details: [],
      index: indexFixture(edit),
      path,
    });
    assert.equal(railBase(temporary), rail);
    assert.ok(section(temporary)?.startsWith(OPENING), temporary);
    const raw = rawIndexFixture();
    edit(raw);
    assert.equal(railBase(embedded(raw, LISTED.id)), rail);
  });

for (const [kind, id] of UNLISTED)
  test(`a ${kind} without a Changes tab shows no comparison details`, () => {
    const path = `/view/${id}/`;
    for (const markup of [
      standaloneMarkup({ path }),
      standaloneMarkup({ details: [], path }),
      embedded(rawIndexFixture(), id),
    ]) {
      assert.match(markup, /mbk-inspect-head/);
      assert.doesNotMatch(markup, /Comparison details/);
      assert.equal(section(markup), undefined);
    }
  });
