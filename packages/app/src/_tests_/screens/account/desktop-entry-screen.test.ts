import assert from "node:assert/strict";
import { test } from "node:test";

import { ToastProvider } from "@firna/ui/toast";
import { createElement } from "react";

import { everyScope } from "../../../api/scopes";
import { icons } from "../../../components/icons";
import { appOrigin } from "../../../config";
import { ConfigurationProvider } from "../../../data/configuration-provider";
import { desktopVerifierKey } from "../../../navigation/desktop-sign-in";
import {
  shellPage,
  shellAuth,
  tabAt,
  withRandomBytes,
  withWindowAsync,
} from "../../page-window";
import { draw, recordingPage, until } from "../../server-render";

/** The verifier 32 bytes of 0xaa make, which the API's own tests exchange. */
const verifier = "a".repeat(64);

const attempt = { verifier, returnTo: "/acme/website" };
const approval = new URL("/oauth/authorize", appOrigin);
approval.search = new URLSearchParams({
  response_type: "code",
  client_id: "mokly-desktop",
  redirect_uri: "mokly://auth/desktop/callback",
  scope: everyScope.join(" "),
  code_challenge: "_-BU_nrgy23GXDr5th1SCfQ5hR20PQulmXM33xVGaOs",
  code_challenge_method: "S256",
  device_label: "Test computer",
}).toString();
const popup = [approval.href, "_blank", "noopener,noreferrer"];

/**
 * The entry screen, loaded through the doubles, under the app's toast stack
 * and the page's configuration answer, which browser sign-in reads. A server render never settles that
 * answer, so browser sign-in draws its waiting form here.
 */
async function entry(mode: "sign-in" | "sign-up") {
  const { EntryScreen } = await import("../../../screens/account/entry-screen");
  return createElement(
    ToastProvider,
    null,
    createElement(
      ConfigurationProvider,
      null,
      createElement(EntryScreen, { mode, returnTo: "/acme/website" }),
    ),
  );
}

/** The sign-in screen's wait that the session guard draws, loaded likewise. */
async function signInWait() {
  const { SignInWait } = await import("../../../screens/account/entry-screen");
  return createElement(SignInWait);
}

test("the window's entry draws one action that opens the browser", async () => {
  for (const mode of ["sign-in", "sign-up"] as const) {
    const screen = await entry(mode);
    const { html, buttons } = draw(recordingPage(shellPage()).page, screen);
    assert.deepEqual(
      buttons.map((button) => [button.label, button.icon]),
      [["Continue in browser", icons.external]],
      mode,
    );
    assert.doesNotMatch(html, /<input/, mode);
    assert.doesNotMatch(html, /fo-account-switch/, mode);

    const browser = draw(recordingPage(tabAt()).page, screen);
    assert.deepEqual(
      browser.buttons.map((button) => button.label),
      ["Continue with GitHub", "Continue with Google", "Continue with email"],
      mode,
    );
  }
});

test("Continue in browser keeps the flow and opens the OAuth approval page", async () => {
  const window = recordingPage(shellPage());
  window.page.moklyDesktopAuth = shellAuth();
  const { buttons } = draw(window.page, await entry("sign-in"));
  await withWindowAsync(window.page, () =>
    withRandomBytes(0xaa, async () => {
      buttons[0].onPress?.();
      await until(() => window.opened.length > 0);
    }),
  );
  assert.deepEqual(window.opened, [popup]);
  assert.equal(
    window.page.sessionStorage.getItem(desktopVerifierKey),
    JSON.stringify(attempt),
  );
  assert.deepEqual(window.assigned, []);
});

test("a window that keeps a verifier waits, and opens the same page again", async () => {
  const window = recordingPage(shellPage());
  window.page.moklyDesktopAuth = shellAuth();
  window.page.sessionStorage.setItem(
    desktopVerifierKey,
    JSON.stringify(attempt),
  );
  const { html, buttons } = draw(window.page, await entry("sign-up"));
  assert.match(html, /<h1>Check your browser<\/h1>/);
  assert.deepEqual(
    buttons.map((button) => [button.label, button.icon]),
    [["Open browser again", icons.external]],
  );
  await withWindowAsync(window.page, async () => {
    buttons[0].onPress?.();
    await until(() => window.opened.length > 0);
  });
  assert.deepEqual(window.opened, [popup]);
  assert.equal(
    window.page.sessionStorage.getItem(desktopVerifierKey),
    JSON.stringify(attempt),
  );
});

test("in the window, the session guard's sign-in wait is the window's entry", async () => {
  const window = recordingPage(shellPage());
  const { html, buttons } = draw(window.page, await signInWait());
  // The window's own panel, so nothing moves when its entry replaces it, and
  // no email field or GitHub action, which the window cannot use.
  assert.match(html, /<h1>Sign in to Mokly<\/h1>/);
  assert.deepEqual(
    buttons.map((button) => [button.label, button.icon]),
    [["Continue in browser", icons.external]],
  );
  assert.doesNotMatch(html, /<input/);
  assert.match(html, /class="fo-wait" aria-busy="true"/);
  assert.match(html, /role="status">Opening Mokly…<\/span>/);
  // Its action waits with it: a press opens nothing.
  buttons[0].onPress?.();
  assert.deepEqual(window.opened, []);

  // A window that keeps a verifier waits for the code.
  const kept = recordingPage(shellPage());
  kept.page.sessionStorage.setItem(desktopVerifierKey, JSON.stringify(attempt));
  const waiting = draw(kept.page, await signInWait());
  assert.match(waiting.html, /<h1>Check your browser<\/h1>/);
  assert.deepEqual(
    waiting.buttons.map((button) => button.label),
    ["Open browser again"],
  );

  // In a browser tab the guard draws the browser's sign-in, waiting.
  const browser = draw(recordingPage(tabAt()).page, await signInWait());
  assert.deepEqual(
    browser.buttons.map((button) => button.label),
    ["Continue with GitHub", "Continue with Google", "Continue with email"],
  );
});
