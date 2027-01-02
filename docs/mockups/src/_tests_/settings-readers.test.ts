/**
 * The settings drawings of readers who reach or change less than an owner: a
 * guest of one project, and a reviewer of the workspace.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { attribute, elements, label } from "./design-site-test-helpers";
import { destination, drawnPage, links, rowLinks } from "./drawn-page";

test("a guest's index and rail list the guest's own panes and the project's", () => {
  // A guest of one project belongs to no workspace, so no list names one.
  const guest = "app/settings/sections/guest";
  const guestPanes = [
    "app/settings/account",
    "app/settings/personal-keys",
    "app/settings/signed-in-apps",
    "app/settings/agents",
    "app/settings/project",
    "app/settings/project-keys",
    "app/settings/access",
    "app/settings/danger",
  ];
  assert.deepEqual(
    rowLinks(drawnPage(guest, "mobile")).map(destination),
    guestPanes,
  );
  assert.deepEqual(
    elements(
      drawnPage(guest, "desktop").main,
      (element) => attribute(element, "class") === "fo-nav-item",
    ).map(destination),
    guestPanes,
  );
});

test("a reviewer's Workspace pane offers no project to create and nothing to change", () => {
  for (const viewport of ["desktop", "mobile"] as const)
    for (const [id, step] of [
      ["app/settings/workspace/reviewer", []],
      ["app/settings/workspace/reviewer/empty", []],
      ["app/settings/workspace", ["Create project"]],
    ] as const) {
      const page = drawnPage(id, viewport);
      const shown = ["Create project", "Choose a repository"].filter(
        (name) => links(page, name).length > 0,
      );
      assert.deepEqual(shown, step, id);
      for (const name of ["Change", "Manage"])
        assert.equal(links(page, name).length, step.length, id + " " + name);
    }
  const empty = label(
    drawnPage("app/settings/workspace/reviewer/empty", "mobile").main,
  );
  assert.match(empty, /No projects yet/);
  assert.match(empty, /Ask an owner or admin to create the first project\./);
});
