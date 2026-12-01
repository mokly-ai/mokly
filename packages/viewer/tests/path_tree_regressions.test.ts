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

test("screen index folders use their rendered row kind for ordering", () => {
  const plain = [
    entry("invoice", "screen", "Zed"),
    entry("apple", "screen", "Apple"),
    entry("folder/child"),
  ];
  const index = [...plain, entry("invoice/component", "component")];
  for (const entries of [plain, index]) {
    const members = entries === index ? [e("invoice/component")] : undefined;
    const hierarchy = treeHierarchy(entries, [
      e("invoice", members),
      e("apple"),
      f("folder", "Folder", [e("folder/child")]),
    ]);
    assert.deepEqual(
      hierarchy.roots.specs.map((node) => node.key),
      ["folder", "apple", "invoice"],
    );
  }
});

test("section pruning removes opposite-kind children from index entry rows", () => {
  const hierarchy = treeHierarchy(
    [entry("account", "screen"), entry("account/button", "component")],
    [e("account", [e("account/button")])],
  );
  const pages = hierarchy.roots.specs[0];
  assert.equal(pages?.kind, "entry");
  assert.equal(pages?.children, undefined);
  assert.equal(
    hierarchy.roots.components[0]?.children?.[0]?.key,
    "account/button",
  );
});

test("hidden folders stay in the wire tree and Changes but disappear from All and search", () => {
  for (const index of [false, true]) {
    const entries = [
      entry("account/private/item"),
      ...(index ? [entry("account/private", "screen", "Private")] : []),
    ];
    const hidden = index
      ? e("account/private", [e("account/private/item")], { hidden: true })
      : f("account/private", "Private", [e("account/private/item")], {
          hidden: true,
        });
    const hierarchy = treeHierarchy(entries, [
      f("account", "Account", [hidden]),
    ]);
    const tree = hierarchy.tree;
    assert.equal(tree[0]?.children?.[0]?.hidden, true);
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
  model.tree[0]!.hidden = true;
  assert.equal(readCatalogueIndex(model).tree[0]?.hidden, true);
});

test("All folder counts exclude hidden children without hiding their Changes ancestry", () => {
  const index = indexFixture((model) => {
    const product = model.tree.find((node) => node.path === "product");
    const browse = product?.children?.find(
      (node) => node.path === "product/browse",
    );
    assert.ok(browse);
    browse.hidden = true;
  });
  const html = standaloneMarkup({ index, path: "/view/guide/" });
  const summary = html
    .slice(html.indexOf('data-nav-folder="folder:product"'))
    .split("</summary>")[0]!;
  assert.match(summary, /class="mbk-nav-count mbk-reset">1<\/span>/);
});
