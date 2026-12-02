import assert from "node:assert/strict";
import test from "node:test";

import type { ShellContext } from "../src/shell/context.js";
import { navLeaf, type NavRowsSource } from "../src/shell/nav_leaf_rows.js";
import type { NavLeafNode } from "../src/shell/nav_tree.js";

const removedVariant: NavLeafNode = {
  entryId: "guide/welcome/error",
  entryKind: "screen",
  key: "removed:guide/welcome/error",
  kind: "leaf",
  label: "Save failed · Removed",
  removedVariant: true,
  title: "Save failed",
};

const emptyVariant: NavLeafNode = {
  entryId: "guide/welcome/empty",
  entryKind: "screen",
  key: "entry:guide/welcome/empty",
  kind: "leaf",
  label: "Empty",
  title: "Empty",
};

/** A current, unmodified screen with one variant and one removed variant. */
const welcome: NavLeafNode = {
  entryId: "guide/welcome",
  entryKind: "screen",
  key: "entry:guide/welcome",
  kind: "leaf",
  label: "Welcome",
  title: "Welcome",
  variants: [emptyVariant, removedVariant],
};

const context: ShellContext = {
  base: "main",
  changedEntries: [removedVariant.entryId],
  changesStatus: "ready",
};

function source(
  view: "all" | "changes",
  activeId?: string,
  search = "",
): NavRowsSource {
  return {
    activeId,
    context,
    state: {
      disclosures: {},
      filterBaseline: undefined,
      selection: { search, tags: [], view },
    },
  };
}

test("an entry row lists no variants and is the current row while one of them shows", () => {
  const row = navLeaf(welcome, 1, source("all", emptyVariant.entryId));
  assert.deepEqual(Object.keys(row), ["kind", "link"]);
  assert.equal(row.link.current, true);
  assert.equal(navLeaf(welcome, 1, source("all")).link.current, false);
});

test("Changes shows the parent of a removed variant with the variant's mark, and opens the parent", () => {
  const changes = navLeaf(welcome, 1, source("changes")).link;
  assert.deepEqual(
    [changes.hidden, changes.changed, changes.changedVariants, changes.href],
    [false, false, true, "/view/guide/welcome/"],
  );
});

test("search keeps the parent row visible while one of its variants matches", () => {
  const visible = (search: string) =>
    !navLeaf(welcome, 1, source("all", undefined, search)).link.hidden;
  assert.equal(visible("empty"), true);
  assert.equal(visible("missing"), false);
});
