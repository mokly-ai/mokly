import assert from "node:assert/strict";
import test from "node:test";

import { readCatalogueIndex } from "../src/catalogue/index_reader.js";
import type { ShellCatalogueRoutedEntry } from "../src/catalogue/scoped_types.js";
import type { HierarchyNode } from "../src/registry/hierarchy.js";

import { rawIndexFixture } from "./catalogue_reader_fixture.js";
import {
  treeRecord as entry,
  treeHierarchy,
  entryNode as e,
  folderNode as f,
} from "./tree_fixture.js";

/** Library and Kit are folders whose own pages and members differ in kind. */
const entries = [
  entry("fx/lib", "component", "Library"),
  entry("fx/lib/guide", "screen", "Guide"),
  entry("fx/kit", "screen", "Kit"),
  entry("fx/kit/badge", "component", "Badge"),
  entry("fx/alpha", "screen", "Alpha"),
  entry("fx/button", "component", "Button"),
  entry("fx/zoo/z", "screen", "Z"),
];

/** An authored order that the default order would not give. */
const tree = [
  f("fx", "Fx", [
    f("fx/zoo", "Zoo", [e("fx/zoo/z")]),
    e("fx/button"),
    f("fx/lib", "Library", [e("fx/lib"), e("fx/lib/guide")], {
      index: "fx/lib",
    }),
    e("fx/alpha"),
    f("fx/kit", "Kit", [e("fx/kit"), e("fx/kit/badge")], { index: "fx/kit" }),
  ]),
];

type Node = HierarchyNode<ShellCatalogueRoutedEntry>;

/** One folder's children, as `kind:key`, with a folder's own-page path. */
function rows(nodes: readonly Node[], key: string): string[] {
  const folder = nodes.find((node) => node.key === key);
  assert.ok(folder?.kind === "folder", `missing ${key}`);
  return folder.children.map((node) =>
    node.kind === "folder" && node.index
      ? `folder:${node.key}=${node.index.path}`
      : `${node.kind}:${node.key}`,
  );
}

test("each section keeps the tree's order and a folder's own page only in its own section", () => {
  const { roots } = treeHierarchy(entries, tree);
  assert.deepEqual(rows(roots.specs, "fx"), [
    "folder:fx/zoo",
    "folder:fx/lib",
    "entry:fx/alpha",
    "folder:fx/kit=fx/kit",
  ]);
  assert.deepEqual(rows(roots.components, "fx"), [
    "entry:fx/button",
    "folder:fx/lib=fx/lib",
    "folder:fx/kit",
  ]);
  const fx = (nodes: readonly Node[]) =>
    nodes.find((node) => node.key === "fx")?.children ?? [];
  assert.deepEqual(rows(fx(roots.specs), "fx/lib"), ["entry:fx/lib/guide"]);
  assert.deepEqual(rows(fx(roots.components), "fx/lib"), ["entry:fx/lib"]);
  assert.deepEqual(rows(fx(roots.components), "fx/kit"), [
    "entry:fx/kit/badge",
  ]);
});

test("the public reader keeps folder orders", () => {
  const model = rawIndexFixture();
  const folder = model.tree.find((node) => node.kind === "folder");
  assert.ok(folder);
  folder.order = ["...", "browse"];
  model.treeOrder = [folder.path.split("/").at(-1)!, "..."];
  const read = readCatalogueIndex(model);
  assert.deepEqual(read.treeOrder, model.treeOrder);
  const kept = read.tree.find((node) => node.path === folder.path);
  assert.deepEqual(kept?.kind === "folder" && kept.order, ["...", "browse"]);
});
