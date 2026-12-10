import assert from "node:assert/strict";
import test from "node:test";

import type { CatalogueNode } from "@mokly/model";

import type { ViewerSelection } from "../src/host/types.js";
import { folderTitleLookup } from "../src/registry/folder_titles.js";
import { createCatalogue } from "../src/shell/catalogue.js";
import { changesActivation } from "../src/shell/changes_activation.js";
import { catalogueNavSections } from "../src/shell/nav_model.js";
import { shellContext } from "../src/shell/projection.js";
import type { ShellRoute } from "../src/shell/routes.js";
import { defaultSelection, revealSelection } from "../src/shell/selection.js";

import {
  publishedScreen,
  publishedScreenVariant,
} from "./published_entries_fixture.js";
import { publishedModel } from "./published_model_fixture.js";

/**
 * Profile is the Account/Profile folder's own page with one variant. The
 * folder also holds a member folder and two member screens.
 */
const screens = [
  ["account/profile", "Profile"],
  ["account/profile/unverified", "Unverified email", "account/profile"],
  ["account/profile/security", "Security"],
  ["account/profile/notifications", "Notifications"],
  ["account/profile/devices/phone", "Phone"],
] as const;
const tree: CatalogueNode[] = [
  {
    kind: "folder",
    path: "account",
    title: "Account",
    children: [
      {
        kind: "folder",
        path: "account/profile",
        title: "Profile",
        index: "account/profile",
        children: [
          {
            kind: "entry",
            path: "account/profile",
            children: [{ kind: "entry", path: "account/profile/unverified" }],
          },
          {
            kind: "folder",
            path: "account/profile/devices",
            title: "Devices",
            children: [
              { kind: "entry", path: "account/profile/devices/phone" },
            ],
          },
          { kind: "entry", path: "account/profile/notifications" },
          { kind: "entry", path: "account/profile/security" },
        ],
      },
    ],
  },
];

/** The entry that Changes activation opens when Changes lists `changed`. */
function opened(
  changed: readonly string[],
  selection: Partial<ViewerSelection> = {},
  requested = "account/profile",
): string {
  const model = publishedModel({
    screens: screens.map(([path, title, variantOf]) => {
      const change = changed.includes(path) ? "changed" : "unmodified";
      return variantOf
        ? publishedScreenVariant(path, title, change, variantOf)
        : publishedScreen(path, title, change);
    }),
    tree,
  });
  const catalogue = createCatalogue(model);
  const selected = {
    ...defaultSelection,
    view: "changes" as const,
    ...selection,
  };
  const entry = catalogue.byPath.get(requested);
  assert.ok(entry);
  const route: ShellRoute = {
    view: { kind: "target", target: { kind: "entry", entry } },
  };
  const activated = changesActivation(
    catalogue,
    shellContext(model, selected),
    selected,
    route,
  );
  assert.equal(activated.view.kind, "target");
  return activated.view.kind === "target"
    ? activated.view.target.entry.path
    : "";
}

test("a parent row opens the parent, also when only a variant or a folder member changed", () => {
  for (const changed of [
    ["account/profile/unverified"],
    ["account/profile/security", "account/profile/devices/phone"],
    ["account/profile", "account/profile/unverified"],
  ])
    assert.equal(opened(changed), "account/profile", changed.join());
});

test("Changes stays on for a parent row that Changes shows, and switches to All for an entry outside it", () => {
  const model = publishedModel({
    screens: screens.map(([path, title, variantOf]) =>
      variantOf
        ? publishedScreenVariant(path, title, "changed", variantOf)
        : publishedScreen(path, title),
    ),
    tree,
  });
  const catalogue = createCatalogue(model);
  const view = (screenPath: string) =>
    revealSelection(
      model,
      folderTitleLookup(catalogue.hierarchy),
      catalogueNavSections(catalogue),
      { ...defaultSelection, view: "changes", screenPath },
    ).view;
  assert.equal(view("account/profile"), "changes");
  assert.equal(view("account/profile/unverified"), "changes");
  assert.equal(view("account/profile/security"), "all");
});
