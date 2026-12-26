import assert from "node:assert/strict";
import test from "node:test";

import { attribute, byClass, byTag, one } from "./helpers/html.js";
import { builtPage } from "./helpers/site-output.js";

/** Safari exposes a list without markers and without a role as a group. */
test("lists without markers state their list role in the built pages", () => {
  const changelog = builtPage("/changelog/");
  const lists = {
    "changelog count chips": byClass(changelog, "site-release-counts"),
    "changelog notes": byClass(changelog, "site-release-notes").flatMap(
      (notes) => byTag(notes, "ul"),
    ),
    "docs overview": byTag(
      one(builtPage("/docs/"), "site-document-body"),
      "ul",
    ),
    "gallery projects": byClass(builtPage("/gallery/"), "site-gallery-grid"),
    "Markdown document": byTag(
      one(builtPage("/privacy/"), "site-document-body"),
      "ul",
    ),
    "plan features": byClass(builtPage("/pricing/"), "site-pricing-features"),
  };
  for (const [name, found] of Object.entries(lists)) {
    assert.notEqual(found.length, 0, `${name}: no list found`);
    assert.deepEqual(
      found
        .map((list) => attribute(list, "role"))
        .filter((role) => role !== "list"),
      [],
      name,
    );
  }
});
