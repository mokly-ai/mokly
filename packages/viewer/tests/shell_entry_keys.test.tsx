import assert from "node:assert/strict";
import { test } from "node:test";

import { ChangesTab } from "../src/shell/changes_tab.js";
import type { ShellContext } from "../src/shell/context.js";
import { CatalogueNav } from "../src/shell/nav.js";
import type { NavLeafNode, NavSectionNode } from "../src/shell/nav_tree.js";
import type { ShellStore } from "../src/shell/store_context.js";

import {
  commandStore,
  commandView,
  initial,
  press,
} from "./shell_command_fixture.js";
import { keyTarget } from "./shell_key_fixture.js";

function leaf(entryId: string, title: string, tags: string[]): NavLeafNode {
  return {
    entryId,
    entryKind: "screen",
    key: `entry:${entryId}`,
    kind: "leaf",
    label: title,
    tags,
    title,
  };
}

const sections: readonly NavSectionNode[] = [
  {
    id: "specs",
    key: "section:specs",
    label: "Specs",
    children: [
      leaf("first", "Demo First", ["review"]),
      {
        kind: "group",
        key: "folder:middle",
        label: "Middle",
        children: [
          leaf("middle/untagged", "Demo Untagged", []),
          leaf("middle/other", "Other", ["review"]),
          leaf("middle/unchanged", "Demo Unchanged", ["review"]),
          leaf("middle/second", "Demo Second", ["review"]),
        ],
      },
      leaf("last", "Demo Last", ["review"]),
    ],
  },
];

const changed = [
  "first",
  "middle/untagged",
  "middle/other",
  "middle/second",
  "last",
];

function treeStore(
  activeId: string | undefined,
  navigateLink: (href: string) => void,
  panelShown: ShellStore["state"]["panelShown"] = "browse",
  view: "changes" | "all" = "changes",
) {
  const context: ShellContext = {
    base: "main",
    changedEntries: changed,
    ...(activeId === undefined ? {} : { activeId }),
  };
  return commandStore({
    navigateLink,
    context,
    sections,
    state: {
      ...initial,
      panelShown,
      selection: {
        ...initial.selection,
        view,
        search: "demo",
        tags: ["review"],
      },
    },
  });
}

test("n and Shift+N follow the filtered tree, start at its ends, and do not wrap", (t) => {
  const show = commandView(t);
  const paths: string[] = [];
  const open = (href: string) => paths.push(href);
  const entry = (id?: string, view?: "changes" | "all") => {
    const store = treeStore(id, open, "browse", view);
    show(<CatalogueNav context={store.context} />, store);
  };
  entry();
  assert.equal(press("n", {}, keyTarget('<input type="search">')), false);
  assert.equal(press("n"), true);
  assert.equal(press("N", { shiftKey: true }), true);
  entry("first");
  assert.equal(press("N", { shiftKey: true }), false);
  assert.equal(press("n", { repeat: true }), true);
  entry("last");
  assert.equal(press("n"), false);
  assert.equal(press("N", { repeat: true, shiftKey: true }), true);
  entry("first", "all");
  assert.equal(press("n"), true);
  assert.deepEqual(paths, [
    "/view/first/",
    "/view/last/",
    "/view/middle/second/",
    "/view/middle/second/",
    "/view/middle/unchanged/",
  ]);
});

test("on Changes the same keys take the change stepper, including held keys and disabled ends", (t) => {
  const show = commandView(t);
  const paths: string[] = [];
  const open = (href: string) => paths.push(href);
  const entry = (path: string, tab: "browse" | "changes") => {
    const store = treeStore(path, open, tab);
    show(
      <>
        <CatalogueNav context={store.context} />
        <ChangesTab details={null} path={path} status="Changed" />
      </>,
      store,
    );
  };
  entry("first", "changes");
  assert.equal(press("N", { shiftKey: true }), false);
  assert.equal(press("n", { repeat: true }), true);
  entry("last", "changes");
  assert.equal(press("n"), false);
  assert.equal(press("N", { repeat: true, shiftKey: true }), true);
  entry("middle/unchanged", "changes");
  assert.equal(press("n"), false, "there is no stepper");
  assert.equal(press("N", { shiftKey: true }), false);
  entry("first", "browse");
  assert.equal(press("n"), true);
  assert.deepEqual(paths, [
    "/view/middle/untagged/",
    "/view/middle/second/",
    "/view/middle/second/",
  ]);
});

test("Shift+C switches All and Changes only if the catalogue offers Changes", (t) => {
  const show = commandView(t);
  const views: string[] = [];
  for (const view of ["all", "changes"] as const) {
    const store = treeStore(undefined, () => {}, "browse", view);
    const setView: ShellStore["setView"] = (next) => views.push(next);
    show(<CatalogueNav context={store.context} />, { ...store, setView });
    assert.equal(press("C", { shiftKey: true }), true);
    assert.equal(press("C", { repeat: true, shiftKey: true }), false);
    show(<CatalogueNav context={{ base: "" }} />, { ...store, setView });
    assert.equal(press("C", { shiftKey: true }), false);
  }
  assert.deepEqual(views, ["changes", "all"]);
});
