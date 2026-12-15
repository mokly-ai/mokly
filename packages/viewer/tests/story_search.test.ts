/**
 * Search also matches the name of the story that a stories entry's page
 * renders (search rule of the folders contract): in the navigation rows, in
 * a route's reveal, and after a publication renames the story.
 */

import assert from "node:assert/strict";
import test from "node:test";

import { folderTitleLookup } from "../src/registry/folder_titles.js";
import { createCatalogue } from "../src/shell/catalogue.js";
import type { ShellContext } from "../src/shell/context.js";
import {
  catalogueNavSections,
  navNodeVisible,
  shareNavSections,
} from "../src/shell/nav_model.js";
import type {
  NavLeafNode,
  NavNode,
  NavSectionNode,
} from "../src/shell/nav_tree.js";
import { defaultSelection, revealSelection } from "../src/shell/selection.js";

import { menuModel } from "./story_entries_fixture.js";

const context: ShellContext = { base: "main", changesStatus: "ready" };

/** Every entry row of the sections in tree order. */
function leaves(sections: readonly NavSectionNode[]): NavLeafNode[] {
  const visit = (nodes: readonly NavNode[]): NavLeafNode[] =>
    nodes.flatMap((node) =>
      node.kind === "group" ? visit(node.children) : [node],
    );
  return sections.flatMap((section) => visit(section.children));
}

/** The paths of the entry rows that a free-text search shows, in tree order. */
function shown(sections: readonly NavSectionNode[], search: string): string[] {
  return leaves(sections)
    .filter((row) =>
      navNodeVisible(row, { view: "all", search, tags: [] }, context),
    )
    .map((row) => row.entryId);
}

test("search finds a stories entry by its own story name or a variant's story name", () => {
  const fixture = menuModel();
  const model = {
    ...fixture,
    components: fixture.components.map((component) =>
      component.path === "menu/expanded"
        ? { ...component, story: { ...component.story, name: "Open menu" } }
        : component,
    ),
  };
  const catalogue = createCatalogue(model);
  const sections = catalogueNavSections(catalogue);
  assert.deepEqual(shown(sections, "Collapsed"), ["menu"]);
  assert.deepEqual(shown(sections, "Open menu"), ["menu"]);
  assert.deepEqual(shown(sections, "first item"), ["plain"]);
  const selected = {
    ...defaultSelection,
    screenPath: "menu",
    search: "collapsed",
  };
  assert.deepEqual(
    revealSelection(
      model,
      folderTitleLookup(catalogue.hierarchy),
      [],
      selected,
    ),
    selected,
  );
});

test("a publication that renames the first story moves the match to the new name", () => {
  // A publication that renames only a story keeps the installed tree.
  const model = menuModel();
  const installed = createCatalogue(model);
  catalogueNavSections(installed);
  const renamed = createCatalogue({
    ...model,
    components: model.components.map((component) =>
      component.path === "menu"
        ? { ...component, story: { ...component.story, name: "Folded" } }
        : component,
    ),
  });
  const sections = shareNavSections(renamed, installed);
  assert.deepEqual(shown(sections, "folded"), ["menu"]);
  assert.deepEqual(shown(sections, "collapsed"), []);
});
