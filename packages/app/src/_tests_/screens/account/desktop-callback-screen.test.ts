import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { beforeEach, test } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { createElement } from "react";

import {
  callbackLandings,
  captureCallbackInput,
} from "../../../navigation/callback-input";
import {
  keptDesktopSignIn,
  storeDesktopSignIn,
} from "../../../navigation/desktop-sign-in";
import { fixtureDesktopOrigin } from "../../desktop-fixture";
import { shellAuth } from "../../page-window";

import { observed, signedIn } from "./desktop-callback-doubles";

const doubles = new URL("./desktop-callback-doubles.ts", import.meta.url).href;
const boundaryPaths = ["/src/session/context.tsx", "/src/data/auth.ts"];
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "expo-router")
      return { url: doubles, shortCircuit: true };
    const resolved = next(specifier, context);
    if (
      context.parentURL?.endsWith(
        "/src/screens/account/desktop-callback-screen.tsx",
      ) &&
      boundaryPaths.some((path) => resolved.url.endsWith(path))
    )
      return { url: doubles, shortCircuit: true };
    return resolved;
  },
});

const landing = fixtureDesktopOrigin + callbackLandings.desktop.route;
const code = "c".repeat(64);
const verifier = "a".repeat(64);
const returnTo = "/new?source=desktop%2Fapp";
const exchanges: [code: string, verifier: string][] = [];
const requestId = "01994f10-0000-7000-8000-0000000000bb";

beforeEach(() => {
  exchanges.length = 0;
  observed.reads = 0;
  observed.adopted.length = 0;
  observed.replaced.length = 0;
  observed.pushed.length = 0;
  window.location.href = landing + "?code=" + code;
  storeDesktopSignIn({ verifier, returnTo });
  captureCallbackInput();
});

async function drawLanding(): Promise<void> {
  const { DesktopCallbackScreen } =
    await import("../../../screens/account/desktop-callback-screen");
  await act(async () => {
    render(
      createElement(SharedUiThemeProvider, {
        theme: paletteUiTheme("light"),
        children: createElement(DesktopCallbackScreen),
      }),
    );
  });
}

test("the OAuth landing exchanges the code once and adopts the session at the stored destination", async () => {
  window.moklyDesktopAuth = shellAuth({
    async exchangeCode(code, verifier) {
      exchanges.push([code, verifier]);
      assert.equal(window.location.href, landing);
      return { ok: true, value: undefined };
    },
  });

  await drawLanding();

  assert.deepEqual(exchanges, [[code, verifier]]);
  assert.equal(keptDesktopSignIn(), undefined);
  assert.equal(observed.reads, 1);
  assert.deepEqual(observed.adopted, [signedIn]);
  assert.deepEqual(observed.replaced, [returnTo]);
  assert.equal(window.location.href, fixtureDesktopOrigin + returnTo);
});

test("an OAuth error keeps the verifier, so a later Allow on the same page still signs the window in", async () => {
  window.moklyDesktopAuth = shellAuth({
    async exchangeCode(code, verifier) {
      exchanges.push([code, verifier]);
      return { ok: true, value: undefined };
    },
  });
  // Cancel on the approval page answers the window with its refusal.
  window.location.href = landing + "?error=access_denied";
  captureCallbackInput();

  await drawLanding();

  assert.deepEqual(exchanges, []);
  assert.deepEqual(keptDesktopSignIn(), { verifier, returnTo });
  const entry = "/sign-in?returnTo=%2Fnew%3Fsource%3Ddesktop%252Fapp";
  assert.deepEqual(observed.replaced, [entry]);

  // The page keeps its approval screen, and its Allow then sends the code.
  cleanup();
  window.location.href = landing + "?code=" + code;
  captureCallbackInput();

  await drawLanding();

  assert.deepEqual(exchanges, [[code, verifier]]);
  assert.equal(keptDesktopSignIn(), undefined);
  assert.deepEqual(observed.adopted, [signedIn]);
  assert.deepEqual(observed.replaced, [entry, returnTo]);
});

for (const { reason, title } of [
  { reason: "invalid_grant", title: "This sign-in has expired" },
  { reason: "internal-error", title: "We couldn’t sign you in" },
] as const) {
  test(`the OAuth landing shows the ${reason} refusal and its reference`, async () => {
    window.moklyDesktopAuth = shellAuth({
      async exchangeCode(code, verifier) {
        exchanges.push([code, verifier]);
        return { ok: false, reason, requestId };
      },
    });

    await drawLanding();

    assert.deepEqual(exchanges, [[code, verifier]]);
    assert.equal(keptDesktopSignIn(), undefined);
    assert.equal(observed.reads, 0);
    assert.deepEqual(observed.adopted, []);
    assert.equal(window.location.href, landing);
    assert.equal(screen.getByRole("heading", { level: 1 }).textContent, title);
    const alert = screen.getByRole("alert");
    assert.equal(alert.querySelector(".fo-sr-only")?.textContent, title);
    const details = alert.querySelector("details");
    assert.ok(details);
    assert.equal(details.open, false);
    assert.equal(details.querySelector("code")?.textContent, requestId);

    const actions = within(screen.getByRole("main")).getAllByRole("button");
    assert.deepEqual(
      actions.map((action) => action.textContent),
      ["Back to sign in"],
    );
    fireEvent.click(actions[0]);
    assert.deepEqual(observed.pushed, ["/sign-in"]);
  });
}
