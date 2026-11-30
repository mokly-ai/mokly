import assert from "node:assert/strict";
import test from "node:test";

import type { CatalogueNode } from "@mokly/model";

import type { ViewerSelection } from "../src/host/types.js";
import { createCatalogue } from "../src/shell/catalogue.js";
import { changesActivation } from "../src/shell/changes_activation.js";
import { shellContext } from "../src/shell/projection.js";
import type { ShellRoute } from "../src/shell/routes.js";
import { defaultSelection } from "../src/shell/selection.js";

import {
  publishedScreen,
  publishedModel,
} from "./published_entries_fixture.js";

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
    screens: screens.map(([path, title, variantOf]) =>
      publishedScreen(
        path,
        title,
        changed.includes(path) ? "changed" : "unmodified",
        variantOf,
      ),
    ),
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

test("an unmodified index screen opens its changed variant, never a folder member", () => {
  assert.equal(
    opened(["account/profile/security", "account/profile/unverified"]),
    "account/profile/unverified",
  );
  assert.equal(
    opened(["account/profile/security", "account/profile/devices/phone"]),
    "account/profile",
  );
});

test("a changed index screen keeps its own row", () => {
  assert.equal(
    opened(["account/profile", "account/profile/unverified"]),
    "account/profile",
  );
});
