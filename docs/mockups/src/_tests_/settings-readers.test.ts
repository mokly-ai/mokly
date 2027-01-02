/**
 * The settings drawings of a reader who reaches less than an owner: a guest of
 * one project.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { attribute, elements, label } from "./design-site-test-helpers";
import { destination, drawnPage, rowLinks } from "./drawn-page";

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
