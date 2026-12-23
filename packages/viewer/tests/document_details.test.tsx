import assert from "node:assert/strict";
import test from "node:test";

import type { CatalogueNode } from "@mokly/model";

import { EntryInspectHead } from "../src/shell/inspect_head.js";

import { catalogueFixture, indexFixture } from "./catalogue_reader_fixture.js";
import { publishedDocument } from "./published_entries_fixture.js";
import { publishedCatalogue } from "./published_model_fixture.js";
import { storeMarkup } from "./shell_markup.js";

/** The public fixture's index, with a tag on the overview document. */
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
  const shell = catalogueFixture(model);
  const entry = shell.byPath.get(path);
  assert.ok(entry, path);
  return storeMarkup(<EntryInspectHead catalogue={shell} entry={entry} />, {
    index: model,
  });
}

test("a document's head shows its tags and Markdown source, and no empty description", () => {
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
});

/** The Guide folder, which holds the current Payment terms document. */
const GUIDE: CatalogueNode = {
  children: [{ kind: "entry", path: "guide/terms" }],
  kind: "folder",
  path: "guide",
  title: "Guide",
};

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
