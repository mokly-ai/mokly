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
  assert.deepEqual(byId.get("product/viewer/switcher"), [
    "product/viewer/switcher/empty",
    "product/viewer/switcher/loading",
    "product/viewer/switcher/error",
    "product/viewer/switcher/no-branches",
  ]);
  assert.deepEqual(byId.get("product/account/sign-in"), [
    "product/account/sign-in/empty",
    "product/account/sign-in/loading",
    "product/account/sign-in/error",
  ]);
  assert.deepEqual(byId.get("product/account/sign-in/github-refused"), []);
  assert.deepEqual(byId.get("product/account/sign-in/desktop"), [
    "product/account/sign-in/desktop/waiting",
  ]);
  // The CLI's loopback listener answers after Allow, so the approval page
  // draws no done state of its own for the CLI.
  assert.deepEqual(byId.get("product/account/oauth-authorize"), [
    "product/account/oauth-authorize/empty",
    "product/account/oauth-authorize/loading",
    "product/account/oauth-authorize/error",
  ]);
  assert.deepEqual(
    byId.get("product/account/oauth-authorize/session-loading"),
    [],
  );
  assert.deepEqual(byId.get("product/account/oauth-authorize/desktop"), [
    "product/account/oauth-authorize/desktop/done",
  ]);
  assert.deepEqual(byId.get("product/account/oauth-code"), [
    "product/account/oauth-code/empty",
    "product/account/oauth-code/loading",
    "product/account/oauth-code/error",
  ]);
  // Each window drawing of a GitHub action is its screen's fourth variant,
  // while the screen's other situations stay screens beside it.
  assert.deepEqual(byId.get("product/settings/account"), [
    "product/settings/account/empty",
    "product/settings/account/loading",
    "product/settings/account/error",
    "product/settings/account/desktop",
  ]);
  assert.deepEqual(byId.get("product/settings/github"), [
    "product/settings/github/empty",
    "product/settings/github/loading",
    "product/settings/github/error",
    "product/settings/github/desktop",
  ]);
  assert.deepEqual(byId.get("product/settings/github/suspended"), []);
  assert.deepEqual(byId.get("product/account/install-app"), [
    "product/account/install-app/empty",
    "product/account/install-app/loading",
    "product/account/install-app/error",
    "product/account/install-app/desktop",
  ]);
  assert.deepEqual(byId.get("product/account/install-app/member"), []);
  assert.deepEqual(byId.get("product/account/invitation-accept"), [
    "product/account/invitation-accept/empty",
    "product/account/invitation-accept/loading",
    "product/account/invitation-accept/error",
  ]);
  assert.deepEqual(byId.get("product/account/invitation-accept/expired"), []);
  assert.deepEqual(
    byId.get("product/account/invitation-accept/open-error"),
    [],
  );
  // Only a project admin makes or revokes a key, so a member's reading of
  // the pane is a screen beside it, with a project with no key as its variant.
  assert.deepEqual(byId.get("product/settings/project-keys"), [
    "product/settings/project-keys/empty",
    "product/settings/project-keys/loading",
    "product/settings/project-keys/error",
  ]);
  assert.deepEqual(byId.get("product/settings/project-keys/member"), [
    "product/settings/project-keys/member/empty",
  ]);
  assert.deepEqual(byId.get("product/settings/project-keys/create"), [
    "product/settings/project-keys/create/loading",
    "product/settings/project-keys/create/error",
    "product/settings/project-keys/create/reveal",
    "product/settings/project-keys/create/copy",
  ]);
  assert.deepEqual(byId.get("product/settings/personal-keys/create"), [
    "product/settings/personal-keys/create/projects",
    "product/settings/personal-keys/create/reveal",
  ]);
  // The desktop app's window draws the pane with its own sign-in marked, and
  // revoking that sign-in is a drawing of the revoke confirmation.
  assert.deepEqual(byId.get("product/settings/signed-in-apps"), [
    "product/settings/signed-in-apps/empty",
    "product/settings/signed-in-apps/loading",
    "product/settings/signed-in-apps/error",
    "product/settings/signed-in-apps/desktop",
  ]);
  assert.deepEqual(byId.get("product/settings/signed-in-apps/revoke"), [
    "product/settings/signed-in-apps/revoke/loading",
    "product/settings/signed-in-apps/revoke/menu",
    "product/settings/signed-in-apps/revoke/current",
  ]);
  assert.deepEqual(byId.get("product/settings/workspace/slug-recovery"), [
    "product/settings/workspace/slug-recovery/error",
  ]);
  assert.deepEqual(byId.get("product/settings/project"), [
    "product/settings/project/empty",
    "product/settings/project/loading",
    "product/settings/project/error",
    "product/settings/project/no-builds",
  ]);
  assert.deepEqual(byId.get("product/viewer/pull-request"), [
    "product/viewer/pull-request/empty",
    "product/viewer/pull-request/loading",
    "product/viewer/pull-request/error",
    "product/viewer/pull-request/publishing",
  ]);
  assert.deepEqual(byId.get("product/viewer/pull-request/closed"), [
    "product/viewer/pull-request/closed/merged",
  ]);
  assert.deepEqual(byId.get("product/viewer/standalone/publish"), [
    "product/viewer/standalone/publish/pull-request",
    "product/viewer/standalone/publish/reader",
    "product/viewer/standalone/publish/publishing",
    "product/viewer/standalone/publish/reader-pull-request",
  ]);
  assert.deepEqual(byId.get("product/viewer/standalone/build"), [
    "product/viewer/standalone/build/empty",
    "product/viewer/standalone/build/loading",
    "product/viewer/standalone/build/error",
    "product/viewer/standalone/build/published",
  ]);
  assert.deepEqual(byId.get("product/viewer/standalone/build/unreadable"), []);
  assert.deepEqual(byId.get("product/viewer/standalone/build/lockfile"), []);
  assert.deepEqual(byId.get("product/viewer/standalone/build/refused"), [
    "product/viewer/standalone/build/refused/cancel",
  ]);
  assert.deepEqual(byId.get("product/viewer/standalone/build/reader"), [
    "product/viewer/standalone/build/reader/plan",
    "product/viewer/standalone/build/reader/plan-loading",
    "product/viewer/standalone/build/reader/queued",
    "product/viewer/standalone/build/reader/running",
  ]);
  assert.deepEqual(byId.get("product/viewer/standalone/publish-refused"), [
    "product/viewer/standalone/publish-refused/pull-request",
  ]);
  assert.deepEqual(byId.get("product/viewer/pull-request/fork"), []);
  assert.deepEqual(byId.get("product/viewer/pull-request/plan"), [
    "product/viewer/pull-request/plan/reader",
  ]);
});
