import assert from "node:assert/strict";
import test from "node:test";

import { isEntryPath } from "@mokly/viewer/data";

import { catalogueEntries, catalogueIndex } from "./catalogue-index";
import mapping from "./fixtures/path-migration.json";

test("every earlier entry has its exact file-derived path and variant slug", () => {
  const index = catalogueIndex();
  const entries = new Map(
    catalogueEntries(index).map((entry) => [entry.path, entry]),
  );
  // `design/skeleton/comments` drew the three bars that the placeholder forms
  // replaced, so it left the catalogue with them. `design/site/pricing` left
  // with the site's pricing page, `product/account/callback/preview-invalid`
  // and its failure left with the preview's sign-in link,
  // `product/viewer/standalone/catalogue/comparison` left with the private
  // comparison overlay, and `product/settings/members/identity` left when the
  // Members list began to show an address-only person on its canonical page.
  // The publishing cards of a reference with nothing ready, the reader's
  // Set up publishing card and a pull request's first build at its alias left
  // when a member's stage began to start a view sandbox there.
  assert.equal(new Set(mapping.map(({ oldId }) => oldId)).size, 265);
  for (const expected of mapping) {
    assert.ok(isEntryPath(expected.path), expected.path);
    const entry = entries.get(expected.path);
    assert.ok(entry, expected.oldId);
    assert.equal(entry.kind, expected.kind, expected.path);
    assert.equal(entry.details.sourcePath, expected.module, expected.path);
    assert.equal(
      "variantOf" in entry ? entry.variantOf : undefined,
      "parent" in expected ? expected.parent : undefined,
    );
    assert.ok(!("id" in entry) && !("navPath" in entry), expected.path);
  }
});
