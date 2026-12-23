/**
 * The catalogue search of the `./data` entry: the current entries that the
 * shell's search keeps, in tree order, for a host that lists them itself.
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import { catalogueSearch } from "../src/data.js";

import { indexFixture } from "./catalogue_reader_fixture.js";

/** The paths that a search keeps. */
function paths(query: string, view?: "all" | "changes"): string[] {
  return catalogueSearch(indexFixture(), query, view).map(
    (entry) => entry.path,
  );
}

test("an empty search lists every current entry but pages, in tree order", () => {
  assert.deepEqual(paths(""), [
    "components/action",
    "components/action/default",
    "product",
    "product/browse/details",
    "product/browse/home",
    "product/browse/home/empty",
    "tour",
  ]);
});

test("each entry names its kind, its parent, and whether Changes includes it", () => {
  const entries = catalogueSearch(indexFixture(), "");
  const byPath = new Map(entries.map((entry) => [entry.path, entry]));
  assert.deepEqual(byPath.get("product/browse/home/empty"), {
    path: "product/browse/home/empty",
    title: byPath.get("product/browse/home/empty")?.title,
    kind: "screen",
    variantOf: "product/browse/home",
    changed: false,
  });
  assert.equal(byPath.get("components/action")?.kind, "component");
  assert.equal(byPath.get("tour")?.kind, "use-case");
  assert.equal(byPath.get("product")?.kind, "document");
  assert.equal(byPath.get("product/browse/home")?.changed, true);
  assert.equal("variantOf" in byPath.get("product/browse/home")!, false);
});

test("a search keeps the shell's matches: a folder title, a tag term, and free text", () => {
  // The Browse folder's title matches every entry below it.
  assert.deepEqual(paths("browse"), [
    "product/browse/details",
    "product/browse/home",
    "product/browse/home/empty",
  ]);
  assert.deepEqual(paths("tag:landing"), [
    "product/browse/home",
    "product/browse/home/empty",
  ]);
  assert.deepEqual(paths("tag:landing empty"), ["product/browse/home/empty"]);
  assert.deepEqual(paths("no such entry"), []);
});

test("the Changes view lists only the entries that Changes includes", () => {
  assert.deepEqual(paths("", "changes"), [
    "product",
    "product/browse/details",
    "product/browse/home",
  ]);
  assert.deepEqual(paths("details", "changes"), ["product/browse/details"]);
});

test("a hidden folder hides its entries in All and search, and Changes keeps them", () => {
  const hidden = indexFixture((raw) => {
    const browse = raw.tree
      .flatMap((node) => (node.kind === "folder" ? node.children : []))
      .find((node) => node.path === "product/browse");
    assert.ok(browse?.kind === "folder");
    browse.hidden = true;
  });
  const found = (query: string, view?: "all" | "changes") =>
    catalogueSearch(hidden, query, view).map((entry) => entry.path);
  assert.deepEqual(found(""), [
    "components/action",
    "components/action/default",
    "product",
    "tour",
  ]);
  assert.deepEqual(found("browse"), []);
  assert.deepEqual(found("", "changes"), [
    "product",
    "product/browse/details",
    "product/browse/home",
  ]);
});
