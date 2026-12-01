import assert from "node:assert/strict";
import test from "node:test";

import type { CatalogueNode } from "@mokly/model";

import { detailKey } from "../src/catalogue/detail_fences.js";
import { EntryInspectHead } from "../src/shell/inspect_head.js";

import {
  catalogueFixture,
  indexFixture,
  rawDetailFixtures,
  detailPairs,
} from "./catalogue_reader_fixture.js";
import {
  publishedCatalogue,
  publishedDocument,
  publishedScreen,
  removedEntry,
} from "./published_entries_fixture.js";
import { storeMarkup } from "./shell_markup.js";

/** The public fixture's index, with a screen that names the overview document. */
function index() {
  return indexFixture((model) => {
    model.documents[0]!.tags = ["guide"];
  });
}

/** The shell catalogue of that index. */
function catalogue() {
  return catalogueFixture(index());
}

function details(path: string): string {
  const model = index();
  const fixtures = rawDetailFixtures();
  fixtures.current["product/browse/details"]!.details.relatedDocs = [
    "mock:product",
    "docs/notes.md",
  ];
  const shell = catalogueFixture(
    model,
    new Map(
      detailPairs(undefined, fixtures).map(([request, detail]) => [
        detailKey(request),
        detail,
      ]),
    ),
  );
  const entry = shell.byPath.get(path);
  assert.ok(entry, path);
  return storeMarkup(<EntryInspectHead catalogue={shell} entry={entry} />, {
    index: model,
  });
}

test("a related document opens its entry, labelled with its title", () => {
  const html = details("product/browse/details");
  assert.match(
    html,
    /<a class="mbk-meta-link mbk-reset" href="\/view\/product\/">Product overview<\/a>/u,
  );
  assert.match(
    html,
    /<code class="mbk-code mbk-reset">docs\/notes\.md<\/code>/u,
  );
  assert.doesNotMatch(html, /mock:product/u);
});

test("a document's Inspect head shows its tags and Markdown source, and no empty description", () => {
  const html = details("product");
  const shell = catalogue();
  const entry = shell.byPath.get("product");
  assert.ok(entry?.kind === "document");
  // The fixture's document has no description, so the head draws no line.
  assert.equal(
    entry.details.status === "ready" && entry.details.value.description,
    "",
  );
  assert.doesNotMatch(html, /mbk-inspect-description/u);
  assert.match(html, /data-mokly-tag="guide"/u);
  assert.match(
    html,
    new RegExp(
      `Source</span>.*?<code class="mbk-code mbk-reset">${entry.details.sourcePath}`,
      "u",
    ),
  );
  assert.doesNotMatch(html, /Why this document/u);
});

/** The Guide folder, which holds the current Payment terms document. */
const GUIDE: CatalogueNode = {
  children: [{ kind: "entry", path: "guide/terms" }],
  kind: "folder",
  path: "guide",
  title: "Guide",
};

test("the catalogue record's source path links its current document", () => {
  const related = ["specs/guide/terms.md", "specs/guide/old.md", "x.md"];
  const billing = publishedScreen("billing", "Billing");
  const invoices = publishedScreen("invoices", "Invoices", "removed");
  const shell = publishedCatalogue({
    documents: [publishedDocument("guide/terms", "Payment terms")],
    removedEntries: [
      removedEntry(publishedDocument("guide/old", "Old terms", "removed"), [
        "Guide",
      ]),
      removedEntry(invoices, []),
    ],
    screens: [billing],
    relatedDocs: { billing: related, invoices: related },
    tree: [{ kind: "entry", path: "billing" }, GUIDE],
  });
  const render = (path: string) => {
    const entry = shell.byPath.get(path);
    assert.ok(entry, path);
    return storeMarkup(<EntryInspectHead catalogue={shell} entry={entry} />);
  };
  const current = render("billing");
  assert.match(
    current,
    /<a class="mbk-meta-link mbk-reset" href="\/view\/guide\/terms\/">Payment terms<\/a><code class="mbk-code mbk-reset">specs\/guide\/old\.md<\/code><code class="mbk-code mbk-reset">x\.md<\/code>/u,
  );
  const removed = render("invoices");
  assert.doesNotMatch(removed, /mbk-meta-link/u);
  assert.match(
    removed,
    /<code class="mbk-code mbk-reset">specs\/guide\/terms\.md<\/code>/u,
  );
});

test("a served document shows its source without the removed dependency list", () => {
  const shell = publishedCatalogue({
    documents: [publishedDocument("guide/terms", "Payment terms")],
    tree: [GUIDE],
  });
  const published = shell.byPath.get("guide/terms");
  assert.ok(published);
  const document = published;
  const markup = storeMarkup(
    <EntryInspectHead catalogue={shell} entry={document} />,
  );
  assert.match(markup, /Source<\/span>.*specs\/guide\/terms\.md/u);
  assert.doesNotMatch(markup, /Dependencies|terms\.svg/u);
});
