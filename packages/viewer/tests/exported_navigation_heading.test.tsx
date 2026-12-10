import assert from "node:assert/strict";
import { test } from "node:test";

import type { CatalogueReadModel } from "@mokly/model";

import { createCatalogue } from "../src/shell/catalogue.js";
import { shellContext } from "../src/shell/projection.js";
import { defaultSelection } from "../src/shell/selection.js";
import { hostRoute } from "../src/shell/store_host_routes.js";
import { workspaceData } from "../src/shell/workspace_data.js";

import { indexFixture, shellModelFixture } from "./catalogue_reader_fixture.js";
import { standaloneMarkup } from "./shell_markup.js";

/** The branch name that the export recorded from its comparison. */
const BASE = "origin/main";
const HEADING =
  '<h3 class="mbk-reset">Comparison details</h3>' +
  `<p class="mbk-reset">Compared with the branch point on ${BASE}.</p>`;

/** The exported index, which carries the base ref of its comparison. */
const named = (): CatalogueReadModel =>
  indexFixture((index) => {
    index.base = BASE;
  });

/**
 * The published fixture's screen, saved component view and document page,
 * and whether the Changes filter lists it: a listed entry's Changes tab
 * names the branch point on its Compared rail, in place of the sentence.
 */
const ENTRIES = [
  ["screen", "product/browse/details", "workspace", true],
  ["saved component view", "components/action/default", "workspace", false],
  ["document page", "guide", "page", false],
] as const;

/**
 * One exported route. Before the entry's detail arrives, the shell shows the
 * temporary view built from the index, as it does after client navigation
 * until the destination's detail loads.
 */
function exported(screenPath: string, loaded: boolean): string {
  return standaloneMarkup({
    index: named(),
    ...(loaded ? {} : { details: [] }),
    path: `/view/${screenPath}/`,
  });
}

/** The comparison details in Details, or undefined when none render. */
const section = (markup: string) =>
  /<section class="mbk-comparison-evidence mbk-reset" data-(?:workspace|page)-evidence="">.*?<\/section>/.exec(
    markup,
  )?.[0];

for (const [kind, screenPath, evidence] of ENTRIES.filter(
  ([, , , changes]) => !changes,
))
  test(`an exported ${kind} names the known branch point before and after its data loads`, () => {
    const opening =
      `<section class="mbk-comparison-evidence mbk-reset" data-${evidence}-evidence="">` +
      HEADING;
    const temporary = section(exported(screenPath, false));
    const loaded = section(exported(screenPath, true));
    assert.ok(temporary);
    assert.ok(loaded);
    assert.ok(temporary.startsWith(opening), temporary);
    assert.ok(loaded.startsWith(opening), loaded);
  });

test("the index fallback keeps the index's base in every delivery, and an index without one stays nameless", () => {
  const nameless = indexFixture((index) => {
    delete index.base;
  });
  for (const [index, base] of [
    [named(), BASE],
    [nameless, ""],
  ] as const) {
    // The temporary workspace of a route whose detail has not arrived.
    const model = shellModelFixture(index, new Map());
    const catalogue = createCatalogue(model);
    for (const [, screenPath, evidence] of ENTRIES) {
      if (evidence !== "workspace") continue;
      const selection = { ...defaultSelection, screenPath };
      const view = hostRoute(catalogue, selection).view;
      if (view.kind !== "target" || view.target.kind !== "entry")
        throw new Error(`Missing fixture route ${screenPath}`);
      const entry = view.target.entry;
      if (entry.kind !== "screen" && entry.kind !== "component")
        throw new Error(`Unexpected fixture entry ${screenPath}`);
      const embedded = { ...shellContext(model, selection), embedded: true };
      for (const context of [embedded, { ...embedded, embedded: false }])
        assert.equal(workspaceData(catalogue, context, entry).base, base);
    }
  }
});
