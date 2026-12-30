/**
 * Which situations each product screen draws as its variants and which stand
 * beside it as screens of their own, as `product-inventory.ts` derives them
 * from the inventory's declarations.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { screenVariantLimit } from "./catalogue-variants";
import { expectedProductScreens } from "./product-inventory";

test("each product screen keeps its states and situations within four variants", () => {
  const screens = expectedProductScreens();
  for (const screen of screens)
    assert.ok(screen.variants.length <= screenVariantLimit, screen.path);
  const byId = new Map(screens.map((screen) => [screen.path, screen.variants]));
  // A project whose repository Mokly has not seen is a screen beside the
  // palette's Threads tab, whose search is the tab's fourth variant.
  assert.deepEqual(byId.get("app/viewer/menus/command-palette/threads"), [
    "app/viewer/menus/command-palette/threads/empty",
    "app/viewer/menus/command-palette/threads/loading",
    "app/viewer/menus/command-palette/threads/error",
    "app/viewer/menus/command-palette/threads/search",
  ]);
  assert.deepEqual(
    byId.get("app/viewer/menus/command-palette/threads/no-branches"),
    [],
  );
  assert.deepEqual(byId.get("app/account/sign-in"), [
    "app/account/sign-in/empty",
    "app/account/sign-in/loading",
    "app/account/sign-in/error",
  ]);
  assert.deepEqual(byId.get("app/account/sign-in/github-refused"), []);
  assert.deepEqual(byId.get("app/account/sign-in/desktop"), [
    "app/account/sign-in/desktop/waiting",
  ]);
  // The CLI's loopback listener answers after Allow, so the approval page
  // draws no done state of its own for the CLI.
  assert.deepEqual(byId.get("app/account/oauth-authorize"), [
    "app/account/oauth-authorize/empty",
    "app/account/oauth-authorize/loading",
    "app/account/oauth-authorize/error",
  ]);
  assert.deepEqual(byId.get("app/account/oauth-authorize/session-loading"), []);
  assert.deepEqual(byId.get("app/account/oauth-authorize/desktop"), [
    "app/account/oauth-authorize/desktop/done",
  ]);
  assert.deepEqual(byId.get("app/account/oauth-code"), [
    "app/account/oauth-code/empty",
    "app/account/oauth-code/loading",
    "app/account/oauth-code/error",
  ]);
  // Each window drawing of a GitHub action is its screen's fourth variant,
  // while the screen's other situations stay screens beside it.
  assert.deepEqual(byId.get("app/settings/account"), [
    "app/settings/account/empty",
    "app/settings/account/loading",
    "app/settings/account/error",
    "app/settings/account/desktop",
  ]);
  assert.deepEqual(byId.get("app/settings/github"), [
    "app/settings/github/empty",
    "app/settings/github/loading",
    "app/settings/github/error",
    "app/settings/github/desktop",
  ]);
  assert.deepEqual(byId.get("app/settings/github/suspended"), []);
  assert.deepEqual(byId.get("app/account/install-app"), [
    "app/account/install-app/empty",
    "app/account/install-app/loading",
    "app/account/install-app/error",
    "app/account/install-app/desktop",
  ]);
  assert.deepEqual(byId.get("app/account/install-app/member"), []);
  assert.deepEqual(byId.get("app/account/invitation-accept"), [
    "app/account/invitation-accept/empty",
    "app/account/invitation-accept/loading",
    "app/account/invitation-accept/error",
  ]);
  assert.deepEqual(byId.get("app/account/invitation-accept/expired"), []);
  assert.deepEqual(byId.get("app/account/invitation-accept/open-error"), []);
  // Only a project admin makes or revokes a key, so a member's reading of
  // the pane is a screen beside it, with a project with no key as its variant.
  assert.deepEqual(byId.get("app/settings/project-keys"), [
    "app/settings/project-keys/empty",
    "app/settings/project-keys/loading",
    "app/settings/project-keys/error",
  ]);
  assert.deepEqual(byId.get("app/settings/project-keys/member"), [
    "app/settings/project-keys/member/empty",
  ]);
  assert.deepEqual(byId.get("app/settings/project-keys/create"), [
    "app/settings/project-keys/create/loading",
    "app/settings/project-keys/create/error",
    "app/settings/project-keys/create/reveal",
    "app/settings/project-keys/create/copy",
  ]);
  assert.deepEqual(byId.get("app/settings/personal-keys/create"), [
    "app/settings/personal-keys/create/projects",
    "app/settings/personal-keys/create/reveal",
  ]);
  // The desktop app's window draws the pane with its own sign-in marked, and
  // revoking that sign-in, or a connected outside app, is a drawing of the
  // revoke confirmation.
  assert.deepEqual(byId.get("app/settings/signed-in-apps"), [
    "app/settings/signed-in-apps/empty",
    "app/settings/signed-in-apps/loading",
    "app/settings/signed-in-apps/error",
    "app/settings/signed-in-apps/desktop",
  ]);
  assert.deepEqual(byId.get("app/settings/signed-in-apps/revoke"), [
    "app/settings/signed-in-apps/revoke/loading",
    "app/settings/signed-in-apps/revoke/menu",
    "app/settings/signed-in-apps/revoke/current",
    "app/settings/signed-in-apps/revoke/outside",
  ]);
  assert.deepEqual(byId.get("app/settings/workspace/slug-recovery"), [
    "app/settings/workspace/slug-recovery/error",
  ]);
  assert.deepEqual(byId.get("app/settings/project"), [
    "app/settings/project/empty",
    "app/settings/project/loading",
    "app/settings/project/error",
    "app/settings/project/no-builds",
  ]);
  assert.deepEqual(byId.get("app/viewer/pull-request"), [
    "app/viewer/pull-request/empty",
    "app/viewer/pull-request/loading",
    "app/viewer/pull-request/error",
  ]);
  assert.deepEqual(byId.get("app/viewer/pull-request/closed"), [
    "app/viewer/pull-request/closed/merged",
  ]);
  assert.deepEqual(byId.get("app/viewer/branch/live"), [
    "app/viewer/branch/live/starting",
    "app/viewer/branch/live/minutes",
    "app/viewer/branch/live/repository",
    "app/viewer/branch/live/failed",
  ]);
  assert.deepEqual(byId.get("app/viewer/pull-request/live"), [
    "app/viewer/pull-request/live/starting",
  ]);
  assert.deepEqual(byId.get("app/viewer/branch/build"), [
    "app/viewer/branch/build/empty",
    "app/viewer/branch/build/loading",
    "app/viewer/branch/build/error",
    "app/viewer/branch/build/published",
  ]);
  assert.deepEqual(byId.get("app/viewer/branch/build/unreadable"), []);
  assert.deepEqual(byId.get("app/viewer/branch/build/bun"), []);
  assert.deepEqual(byId.get("app/viewer/branch/build/refused"), [
    "app/viewer/branch/build/refused/cancel",
  ]);
  assert.deepEqual(byId.get("app/viewer/branch/build/reader"), [
    "app/viewer/branch/build/reader/plan",
    "app/viewer/branch/build/reader/plan-loading",
    "app/viewer/branch/build/reader/queued",
    "app/viewer/branch/build/reader/running",
  ]);
  assert.deepEqual(byId.get("app/viewer/pull-request/fork"), []);
  assert.deepEqual(byId.get("app/viewer/pull-request/plan"), [
    "app/viewer/pull-request/plan/reader",
  ]);
});
