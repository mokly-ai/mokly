import assert from "node:assert/strict";
import { test } from "node:test";

import type { CatalogueReadModel } from "@mokly/model";

import { indexFixture, rawIndexFixture } from "./catalogue_reader_fixture.js";
import {
  CHANGED,
  CHANGED_REASONS,
  CHANGED_SECTION,
  publishedDetails,
  publishedIndex,
} from "./page_evidence_fixture.js";
import { embeddedMarkup } from "./presentation_v7_helpers.js";
import { standaloneMarkup } from "./shell_markup.js";

const HEADING = '<h3 class="mbk-reset">Comparison details</h3>';

/**
 * The published fixture's screen, saved component view and document page,
 * with the Details that each shows after the shared heading, and whether
 * the Changes filter lists it, which moves its Details to its Changes tab.
 */
const ENTRIES = [
  {
    kind: "screen",
    id: "product/browse/details",
    changes: true,
    evidence: "data-workspace-evidence",
    rest:
      '<p class="mbk-reset">The previous version is at <code class="mbk-code mbk-reset">product/details</code>, where it was before the move.</p>' +
      '<p class="mbk-reset">This stylesheet changed, but none of the changed styles apply to this screen.</p>' +
      '<p class="mbk-reset">Examined and excluded:</p><ul class="mbk-reset"><li class="mbk-reset">mockups/action.css</li></ul>' +
      '<p class="mbk-reset">No changes to this screen.</p>',
  },
  {
    kind: "saved component view",
    id: "components/action/default",
    changes: false,
    evidence: "data-workspace-evidence",
    rest:
      '<dl class="mbk-props mbk-reset"><div class="mbk-reset"><dt class="mbk-reset">Saved variant</dt><dd class="mbk-reset">Default</dd></div></dl>' +
      '<p class="mbk-reset">This stylesheet changed, but none of the changed styles apply to this variant.</p>' +
      '<p class="mbk-reset">Examined and excluded:</p><ul class="mbk-reset"><li class="mbk-reset">mockups/action.css</li></ul>' +
      '<p class="mbk-reset">No changes to this variant.</p>',
  },
  {
    kind: "document page",
    id: "guide",
    changes: false,
    evidence: "data-page-evidence",
    rest:
      '<p class="mbk-reset">This stylesheet changed, but none of the changed styles apply to this page.</p>' +
      '<p class="mbk-reset">Examined and excluded:</p><ul class="mbk-reset"><li class="mbk-reset">mockups/page.css</li></ul>' +
      '<p class="mbk-reset">No changes to this page.</p>',
  },
] as const;

/** The entries without a Changes tab, whose Details name the branch point. */
const INSPECTED = ENTRIES.filter((entry) => !entry.changes);

/** The fixture index without a base ref: no delivery knows a branch name. */
function nameless(): CatalogueReadModel {
  const index = rawIndexFixture();
  delete index.base;
  return index;
}

/** Render one entry as an embedding host does, from the index alone. */
function embedded(index: CatalogueReadModel, screenPath: string): string {
  return embeddedMarkup({ index, defaultSelection: { screenPath } }).replaceAll(
    "<!-- -->",
    "",
  );
}

/** The comparison details in Details, or undefined when none render. */
const section = (markup: string) =>
  /<section class="mbk-comparison-evidence mbk-reset" data-(?:workspace|page)-evidence="">.*?<\/section>/.exec(
    markup,
  )?.[0];

for (const entry of ENTRIES)
  test(`a ${entry.kind} of an index without a base keeps its Details without the branch-point sentence`, () => {
    const index = indexFixture((model) => {
      delete model.base;
    });
    assert.equal(
      section(standaloneMarkup({ index, path: `/view/${entry.id}/` })),
      `<section class="mbk-comparison-evidence mbk-reset" ${entry.evidence}="">` +
        `${HEADING}${entry.rest}</section>`,
    );
  });

test("a changed page of an index without a base keeps each file and style without the sentence", () => {
  const sentence =
    '<p class="mbk-reset">Compared with the branch point on origin/main.</p>';
  assert.ok(CHANGED_SECTION.includes(sentence));
  const html = standaloneMarkup({
    index: publishedIndex(
      { changes: { status: "ready", kind: "changed", included: true } },
      null,
    ),
    details: publishedDetails(CHANGED, CHANGED_REASONS),
    path: "/view/guide/",
  });
  assert.equal(section(html), CHANGED_SECTION.replace(sentence, ""));
});

for (const entry of INSPECTED)
  test(`a standalone ${entry.kind} names the index's branch point after the heading`, () => {
    const details = section(standaloneMarkup({ path: `/view/${entry.id}/` }));
    assert.ok(details);
    assert.ok(
      details.startsWith(
        `<section class="mbk-comparison-evidence mbk-reset" ${entry.evidence}="">` +
          `${HEADING}<p class="mbk-reset">Compared with the branch point on main.</p>`,
      ),
      details,
    );
  });

test("an embedded entry names the branch point exactly when its index has a base", () => {
  for (const entry of INSPECTED) {
    const opening = `<section class="mbk-comparison-evidence mbk-reset" ${entry.evidence}="">${HEADING}`;
    const named = section(embedded(rawIndexFixture(), entry.id));
    const unnamed = section(embedded(nameless(), entry.id));
    assert.ok(named && unnamed);
    assert.ok(
      named.startsWith(
        `${opening}<p class="mbk-reset">Compared with the branch point on main.</p>`,
      ),
      named,
    );
    assert.ok(unnamed.startsWith(opening), unnamed);
    assert.doesNotMatch(unnamed, /Compared with the branch point/);
  }
});

test("a screen that the Changes filter lists names the branch point on its Compared rail, and its Details leave out the sentence", () => {
  const [screen] = ENTRIES;
  const markup = standaloneMarkup({ path: `/view/${screen.id}/` });
  assert.match(
    markup,
    /<span class="mbk-compared-side mbk-reset">Before<\/span> <span class="mbk-compared-name mbk-reset">Branch point on <code class="mbk-reset">main<\/code><\/span>/,
  );
  assert.equal(
    section(markup),
    `<section class="mbk-comparison-evidence mbk-reset" ${screen.evidence}="">` +
      `${HEADING}${screen.rest}</section>`,
  );
});
