import assert from "node:assert/strict";
import test from "node:test";

import { readCatalogueIndex } from "../src/catalogue/index_reader.js";
import type { ViewerSelection } from "../src/host/types.js";
import type { ShellContext } from "../src/shell/context.js";
import { navNodeVisible } from "../src/shell/nav_model.js";
import { buildNavSections } from "../src/shell/nav_tree.js";

import { indexFixture, rawIndexFixture } from "./catalogue_reader_fixture.js";
import { standaloneMarkup } from "./shell_markup.js";
import {
  treeRecord as entry,
  treeHierarchy,
  entryNode as e,
  folderNode as f,
} from "./tree_fixture.js";

const selection = (
  view: "all" | "changes",
  search = "",
): Pick<ViewerSelection, "view" | "search" | "tags"> => ({
  view,
  search,
  tags: [],
});
const context: ShellContext = {
  base: "main",
  changesStatus: "ready",
  changedEntries: ["account/private/item"],
};

test("hidden folders stay in the wire tree and Changes but disappear from All and search", () => {
  for (const index of [false, true]) {
    const entries = [
      entry("account/private/item"),
      ...(index ? [entry("account/private", "screen", "Private")] : []),
    ];
    const hidden = f(
      "account/private",
      "Private",
      [...(index ? [e("account/private")] : []), e("account/private/item")],
      { hidden: true, ...(index ? { index: "account/private" } : {}) },
    );
    const hierarchy = treeHierarchy(entries, [
      f("account", "Account", [hidden]),
    ]);
    const account = hierarchy.tree[0];
    const folder = account?.kind === "folder" ? account.children[0] : undefined;
    assert.ok(folder?.kind === "folder");
    assert.equal(folder.hidden, true);
    const nodes = buildNavSections(hierarchy)[0]!.children;
    assert.equal(navNodeVisible(nodes[0]!, selection("all"), context), false);
    assert.equal(
      navNodeVisible(nodes[0]!, selection("all", "item"), context),
      false,
    );
    assert.equal(
      navNodeVisible(nodes[0]!, selection("changes"), context),
      true,
    );
    assert.deepEqual(hierarchy.ancestorsByPath.get("account/private/item"), [
      "Account",
      "Private",
    ]);
  }
});

test("the public reader keeps hidden folder metadata", () => {
  const model = rawIndexFixture();
  const folder = model.tree[0];
  assert.ok(folder?.kind === "folder");
  folder.hidden = true;
  const read = readCatalogueIndex(model).tree[0];
  assert.equal(read?.kind === "folder" && read.hidden, true);
});

test("All folder counts exclude hidden children without hiding their Changes ancestry", () => {
  const index = indexFixture((model) => {
    const product = model.tree.find((node) => node.path === "product");
    const browse =
      product?.kind === "folder"
        ? product.children.find((node) => node.path === "product/browse")
        : undefined;
    assert.ok(browse?.kind === "folder");
    browse.hidden = true;
  });
  const html = standaloneMarkup({ index, path: "/view/guide/" });
  const summary = html
    .slice(html.indexOf('data-nav-folder="folder:product"'))
    .split("</summary>")[0]!;
  assert.match(summary, /class="mbk-nav-count mbk-reset">1<\/span>/);
});
