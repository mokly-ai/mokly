/**
 * The desktop app's sign-in through the browser: the entry screen of the
 * app's window, the approval page for the client `mokly-desktop` in the
 * browser, which replaced the connect page, and the landing in the window
 * that exchanges its code. `desktop-sign-in.md` sets the entry, and
 * `auth-callbacks.md` the landing.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { devices, exampleCode } from "../fixtures/api-keys";
import { onboarding } from "../fixtures/product-states";
import { everything } from "../fixtures/scopes";

import { accessItems, drawings, heading } from "./account-page";
import { byClass, label } from "./design-site-test-helpers";
import { actions, destination, links } from "./drawn-page";

test("the window's entry opens the desktop app's approval page and offers no other way in", () => {
  for (const [id, title, action] of [
    [
      "product/account/sign-in/desktop",
      "Sign in to Mokly",
      "Continue in browser",
    ],
    [
      "product/account/sign-up/desktop",
      "Create your account",
      "Continue in browser",
    ],
    [
      "product/account/sign-in/desktop/waiting",
      "Check your browser",
      "Open browser again",
    ],
    [
      "product/account/sign-up/desktop/waiting",
      "Check your browser",
      "Open browser again",
    ],
  ] as const)
    for (const [where, page] of drawings(id)) {
      assert.deepEqual(heading(page), [title, undefined], where);
      assert.deepEqual(actions(page), [["primary", action]], where);
      assert.deepEqual(
        links(page, action).map(destination),
        ["product/account/oauth-authorize/desktop"],
        where,
      );
      // No email field, and no switch to the other entry screen: the browser
      // signs in with every way in before the approval page.
      assert.ok(!page.html.includes("<input"), where + " draws no field");
      assert.equal(byClass(page.main, "fo-account-switch").length, 0, where);
    }
});

test("the desktop app asks for everything, and Allow and Cancel hand their answer to the app", () => {
  for (const [where, page] of drawings(
    "product/account/oauth-authorize/desktop",
  )) {
    // The line names the account where the reader decides, so it stays even
    // when the header shows the same reader.
    assert.deepEqual(
      heading(page),
      ["Sign in to the Mokly app", "Signed in as " + onboarding.email],
      where,
    );
    assert.deepEqual(
      actions(page),
      [
        ["primary", "Allow"],
        ["secondary", "Use another account"],
        ["quiet", "Cancel"],
      ],
      where,
    );
    assert.deepEqual(accessItems(page), [everything], where);
    // The app sends its computer's name, which only Signed-in apps shows.
    assert.ok(!page.html.includes(devices.laptop), where + " device");
    assert.deepEqual(
      links(page, "Allow").map(destination),
      ["product/account/oauth-authorize/desktop/done"],
      where,
    );
    // The refusal opens the app too, which shows its entry again.
    assert.deepEqual(
      links(page, "Cancel").map(destination),
      ["product/account/sign-in/desktop"],
      where,
    );
  }
  // The code opened the app; Open Mokly opens it again, into the landing.
  for (const [where, page] of drawings(
    "product/account/oauth-authorize/desktop/done",
  )) {
    assert.deepEqual(
      heading(page),
      ["Continue in the Mokly app", undefined],
      where,
    );
    assert.deepEqual(actions(page), [["primary", "Open Mokly"]], where);
    assert.deepEqual(
      links(page, "Open Mokly").map(destination),
      ["product/account/callback"],
      where,
    );
  }
});

test("the window's landing returns to the window's entry", () => {
  for (const id of [
    "product/account/callback/desktop-expired",
    "product/account/callback/desktop-expired/failure",
  ])
    for (const [where, page] of drawings(id))
      assert.deepEqual(
        links(page, "Back to sign in").map(destination),
        ["product/account/sign-in/desktop"],
        where,
      );
});

test("no desktop sign-in drawing shows the code, the verifier or the scheme address", () => {
  for (const id of [
    "product/account/sign-in/desktop",
    "product/account/sign-in/desktop/waiting",
    "product/account/sign-up/desktop",
    "product/account/sign-up/desktop/waiting",
    "product/account/oauth-authorize/desktop",
    "product/account/oauth-authorize/desktop/done",
    "product/account/callback/desktop-expired",
    "product/account/callback/desktop-expired/failure",
  ])
    for (const [where, page] of drawings(id)) {
      assert.ok(!page.html.includes("mokly://"), where + " scheme address");
      assert.ok(!page.html.includes(exampleCode), where + " code");
      assert.doesNotMatch(
        label(page.main),
        /grant|verifier|\b[0-9a-f]{64}\b/i,
        where,
      );
    }
});
