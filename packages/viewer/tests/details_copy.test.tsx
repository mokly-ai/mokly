import assert from "node:assert/strict";
import { test } from "node:test";

import type { CatalogueReadModel } from "@mokly/model";

import { EntryInspectHead } from "../src/shell/inspect_head.js";

import {
  catalogueFixture,
  indexFixture,
  withDarkViews,
} from "./catalogue_reader_fixture.js";
import { storeMarkup } from "./shell_markup.js";

/** The Details body of one current or removed entry of the edited fixture. */
function details(path: string, edit: (index: CatalogueReadModel) => void) {
  const catalogue = catalogueFixture(indexFixture(edit));
  const entry =
    catalogue.entries.find((candidate) => candidate.path === path) ??
    catalogue.removedEntries.find((record) => record.entry.path === path)
      ?.entry;
  assert.ok(entry, path);
  return storeMarkup(<EntryInspectHead catalogue={catalogue} entry={entry} />);
}

const row = (label: string) =>
  new RegExp(
    `<span class="mbk-meta-k mbk-reset">${label}</span><span class="mbk-meta-v mbk-reset">([^<]*)</span>`,
  );

test("a screen's declared address follows its source in a code chip, and a screen without one has no Address row", () => {
  const home = "product/browse/home";
  const markup = details(home, (index) => {
    const screen = index.screens.find((candidate) => candidate.path === home);
    assert.ok(screen);
    screen.address = "example.test/welcome";
  });
  assert.match(
    markup,
    /Source<\/span><span class="mbk-meta-v mbk-reset"><code class="mbk-code mbk-reset">[^<]*<\/code><\/span><\/div><div class="mbk-meta-row mbk-reset" data-inspect-address=""><span class="mbk-meta-k mbk-reset">Address<\/span><span class="mbk-meta-v mbk-reset"><code class="mbk-code mbk-reset">example\.test\/welcome<\/code><\/span><\/div>/,
  );
  assert.doesNotMatch(
    details(home, () => {}),
    /data-inspect-address|>Address</,
  );
});

test("the head repeats neither the schemes of Frames nor the parent of Variants", () => {
  const labels = (markup: string) =>
    [...markup.matchAll(/<span class="mbk-meta-k mbk-reset">([^<]*)</gu)].map(
      ([, label]) => label,
    );
  const screen = "product/browse/details";
  const dark = details(screen, (index) => {
    const entry = index.screens.find(({ path }) => path === screen);
    assert.ok(entry);
    entry.colorSchemes = ["light", "dark"];
    entry.views = withDarkViews(entry.views);
  });
  assert.deepEqual(labels(dark), ["Path", "Source", "Moved from", "Used by"]);
  const variant = details("components/action/default", () => {});
  assert.deepEqual(labels(variant), ["Path", "Source"]);
});

test("a removed entry names its folders, and a top-level one has no empty Location row", () => {
  const removed = "product/removed-page";
  const nested = details(removed, (index) => {
    index.removedEntries[0]!.folderTitles = ["Product overview", "Guides"];
  });
  assert.equal(row("Location").exec(nested)?.[1], "Product overview › Guides");
  const top = details(removed, (index) => {
    index.removedEntries[0]!.folderTitles = [];
  });
  assert.doesNotMatch(top, /Location/);
  assert.match(top, /<span class="mbk-meta-k mbk-reset">Source<\/span>/);
});
