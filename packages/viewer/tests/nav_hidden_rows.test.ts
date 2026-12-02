import assert from "node:assert/strict";
import test from "node:test";

import type { ShellContext } from "../src/shell/context.js";
import { navLeafVisible, navNodeVisible } from "../src/shell/nav_model.js";
import {
  buildNavSections,
  type NavLeafNode,
  type NavNode,
  type NavSectionNode,
} from "../src/shell/nav_tree.js";

import {
  treeRecord as entry,
  treeHierarchy,
  entryNode as e,
  folderNode as f,
} from "./tree_fixture.js";

const all = { view: "all", search: "", tags: [] } as const;
const changes = { view: "changes", search: "", tags: [] } as const;

function context(changedEntries: readonly string[]): ShellContext {
  return {
    base: "main",
    changedEntries,
    changesStatus: "ready",
  };
}

/** The hidden folder's group and its own row, under its visible parent. */
function hiddenIndexRow(
  sections: readonly NavSectionNode[],
  id: NavSectionNode["id"],
  path: string,
): { folder: NavNode; row: NavLeafNode } {
  const section = sections.find((candidate) => candidate.id === id);
  const parent = section?.children[0];
  assert.ok(parent?.kind === "group", `${id}: missing fx folder`);
  const folder = parent.children.find(
    (node) => node.kind === "group" && node.key === `folder:${path}`,
  );
  assert.ok(folder?.kind === "group", `${id}: missing ${path} folder`);
  const row = folder.children[0];
  assert.ok(row?.kind === "leaf" && row.entryId === path, `${id}: ${path}`);
  return { folder, row };
}

for (const [kind, section] of [
  ["screen", "specs"],
  ["component", "components"],
] as const) {
  test(`a hidden folder's own ${kind} hides with its variants and the folder's members in All and search`, () => {
    const hierarchy = treeHierarchy(
      [
        entry("fx/open", kind, "Open"),
        entry("fx/vault", kind, "Vault"),
        entry("fx/vault/sealed", kind, "Sealed", { variantOf: "fx/vault" }),
        entry("fx/vault/item", kind, "Item"),
      ],
      [
        f("fx", "Fx", [
          e("fx/open"),
          f(
            "fx/vault",
            "Vault",
            [e("fx/vault", [e("fx/vault/sealed")]), e("fx/vault/item")],
            { index: "fx/vault", hidden: true },
          ),
        ]),
      ],
    );
    const { folder, row } = hiddenIndexRow(
      buildNavSections(hierarchy),
      section,
      "fx/vault",
    );
    const [sealed] = row.variants ?? [];
    const item = folder.kind === "group" ? folder.children[1] : undefined;
    assert.ok(sealed && item?.kind === "leaf");
    assert.deepEqual(
      [row.hidden, sealed.hidden, item.hidden],
      [true, true, true],
    );
    const leaves: readonly NavLeafNode[] = [sealed, item];
    for (const selection of [all, { ...all, search: "sealed" }])
      for (const node of leaves)
        assert.equal(
          navLeafVisible(node, selection, context([])),
          false,
          `${node.entryId} ${selection.search}`,
        );
    assert.equal(navNodeVisible(folder, all, context([])), false);
    const changed = context(["fx/vault/sealed"]);
    assert.equal(navLeafVisible(sealed, changes, changed), true);
    assert.equal(navNodeVisible(folder, changes, changed), true);
  });
}
