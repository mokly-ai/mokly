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
  assert.deepEqual(byId.get("viewer/switcher"), [
    "viewer/switcher/empty",
    "viewer/switcher/loading",
    "viewer/switcher/error",
    "viewer/switcher/no-branches",
  ]);
  assert.deepEqual(byId.get("account/sign-in"), [
    "account/sign-in/empty",
    "account/sign-in/loading",
    "account/sign-in/error",
  ]);
  assert.deepEqual(byId.get("account/sign-in/github-refused"), []);
  assert.deepEqual(byId.get("account/sign-in/desktop"), [
    "account/sign-in/desktop/waiting",
  ]);
  // The CLI's loopback listener answers after Allow, so the approval page
  // draws no done state of its own for the CLI.
  assert.deepEqual(byId.get("account/oauth-authorize"), [
    "account/oauth-authorize/empty",
    "account/oauth-authorize/loading",
    "account/oauth-authorize/error",
  ]);
  assert.deepEqual(byId.get("account/oauth-authorize/session-loading"), []);
  assert.deepEqual(byId.get("account/oauth-authorize/desktop"), [
    "account/oauth-authorize/desktop/done",
  ]);
  assert.deepEqual(byId.get("account/oauth-code"), [
    "account/oauth-code/empty",
    "account/oauth-code/loading",
    "account/oauth-code/error",
  ]);
  // Each window drawing of a GitHub action is its screen's fourth variant,
  // while the screen's other situations stay screens beside it.
  assert.deepEqual(byId.get("settings/account"), [
    "settings/account/empty",
    "settings/account/loading",
    "settings/account/error",
    "settings/account/desktop",
  ]);
  assert.deepEqual(byId.get("settings/github"), [
    "settings/github/empty",
    "settings/github/loading",
    "settings/github/error",
    "settings/github/desktop",
  ]);
  assert.deepEqual(byId.get("settings/github/suspended"), []);
  assert.deepEqual(byId.get("account/install-app"), [
    "account/install-app/empty",
    "account/install-app/loading",
    "account/install-app/error",
    "account/install-app/desktop",
  ]);
  assert.deepEqual(byId.get("account/install-app/member"), []);
  assert.deepEqual(byId.get("account/invitation-accept"), [
    "account/invitation-accept/empty",
    "account/invitation-accept/loading",
    "account/invitation-accept/error",
  ]);
  assert.deepEqual(byId.get("account/invitation-accept/expired"), []);
  assert.deepEqual(byId.get("account/invitation-accept/open-error"), []);
  // Only a project admin makes or revokes a key, so a member's reading of
  // the pane is a screen beside it, with a project with no key as its variant.
  assert.deepEqual(byId.get("settings/project-keys"), [
    "settings/project-keys/empty",
    "settings/project-keys/loading",
    "settings/project-keys/error",
  ]);
  assert.deepEqual(byId.get("settings/project-keys/member"), [
    "settings/project-keys/member/empty",
  ]);
  assert.deepEqual(byId.get("settings/project-keys/create"), [
    "settings/project-keys/create/loading",
    "settings/project-keys/create/error",
    "settings/project-keys/create/reveal",
    "settings/project-keys/create/copy",
  ]);
  assert.deepEqual(byId.get("settings/personal-keys/create"), [
    "settings/personal-keys/create/projects",
    "settings/personal-keys/create/reveal",
  ]);
  // The desktop app's window draws the pane with its own sign-in marked, and
  // revoking that sign-in is a drawing of the revoke confirmation.
  assert.deepEqual(byId.get("settings/signed-in-apps"), [
    "settings/signed-in-apps/empty",
    "settings/signed-in-apps/loading",
    "settings/signed-in-apps/error",
    "settings/signed-in-apps/desktop",
  ]);
  assert.deepEqual(byId.get("settings/signed-in-apps/revoke"), [
    "settings/signed-in-apps/revoke/loading",
    "settings/signed-in-apps/revoke/menu",
    "settings/signed-in-apps/revoke/current",
  ]);
  assert.deepEqual(byId.get("settings/workspace/slug-recovery"), [
    "settings/workspace/slug-recovery/error",
  ]);
  assert.deepEqual(byId.get("settings/project"), [
    "settings/project/empty",
    "settings/project/loading",
    "settings/project/error",
    "settings/project/no-builds",
  ]);
  assert.deepEqual(byId.get("viewer/pull-request"), [
    "viewer/pull-request/empty",
    "viewer/pull-request/loading",
    "viewer/pull-request/error",
    "viewer/pull-request/publishing",
  ]);
  assert.deepEqual(byId.get("viewer/pull-request/closed"), [
    "viewer/pull-request/closed/merged",
  ]);
  assert.deepEqual(byId.get("viewer/standalone/publish"), [
    "viewer/standalone/publish/pull-request",
    "viewer/standalone/publish/reader",
    "viewer/standalone/publish/publishing",
    "viewer/standalone/publish/reader-pull-request",
  ]);
  assert.deepEqual(byId.get("viewer/standalone/build"), [
    "viewer/standalone/build/empty",
    "viewer/standalone/build/loading",
    "viewer/standalone/build/error",
    "viewer/standalone/build/published",
  ]);
  assert.deepEqual(byId.get("viewer/standalone/build/unreadable"), []);
  assert.deepEqual(byId.get("viewer/standalone/build/lockfile"), []);
  assert.deepEqual(byId.get("viewer/standalone/build/refused"), [
    "viewer/standalone/build/refused/cancel",
  ]);
  assert.deepEqual(byId.get("viewer/standalone/build/reader"), [
    "viewer/standalone/build/reader/plan",
    "viewer/standalone/build/reader/plan-loading",
    "viewer/standalone/build/reader/queued",
    "viewer/standalone/build/reader/running",
  ]);
  assert.deepEqual(byId.get("viewer/standalone/publish-refused"), [
    "viewer/standalone/publish-refused/pull-request",
  ]);
  assert.deepEqual(byId.get("viewer/pull-request/fork"), []);
  assert.deepEqual(byId.get("viewer/pull-request/plan"), [
    "viewer/pull-request/plan/reader",
  ]);
});
