import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { afterEach, beforeEach, test } from "node:test";
import { setImmediate } from "node:timers/promises";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { createElement } from "react";

import { boundary, settle } from "./oauth-authorize-doubles";

/**
 * The approval page in a DOM, signed in: where each answer sends the
 * browser. Expo Router resolves to the press doubles, and the session and the
 * authorization request to `oauth-authorize-doubles.ts`. The page's own
 * `window.location` records each address it is sent to. The hooks belong to
 * this file's own test process.
 */
const pressDoubles = new URL("../../press-doubles.ts", import.meta.url).href;
const doubles = new URL("./oauth-authorize-doubles.ts", import.meta.url).href;
const doubled = ["/src/session/context.tsx", "/src/data/oauth.ts"];
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "expo-router")
      return { url: pressDoubles, shortCircuit: true };
    const resolved = next(specifier, context);
    if (
      context.parentURL !== doubles &&
      doubled.some((path) => resolved.url.endsWith(path))
    )
      return { url: doubles, shortCircuit: true };
    return resolved;
  },
});

const loopback = "http://127.0.0.1:41926/callback";

/** One approval request, as `mokly login` or the desktop app opens it. */
function request(client: "mokly-cli" | "mokly-desktop", scope: string) {
  const query = new URLSearchParams({
    response_type: "code",
    client_id: client,
    scope,
    state: "xyz",
    code_challenge: "_-BU_nrgy23GXDr5th1SCfQ5hR20PQulmXM33xVGaOs",
    code_challenge_method: "S256",
  });
  if (client === "mokly-cli") query.set("redirect_uri", loopback);
  return "?" + query.toString();
}

/** Every address the page assigned itself, and every one it replaced itself with. */
const sent = { assigned: [] as string[], replaced: [] as string[] };

/**
 * A reader who prefers reduced motion, so a busy control's spinner holds
 * still: a spinning one schedules frames for as long as its write runs, and
 * React would never settle while a test holds a write in flight.
 */
function preferReducedMotion(): void {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)",
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }),
  });
}

beforeEach(() => {
  preferReducedMotion();
  sent.assigned.length = 0;
  sent.replaced.length = 0;
  for (const [method, list] of [
    ["assign", sent.assigned],
    ["replace", sent.replaced],
  ] as const)
    Object.defineProperty(window.location, method, {
      configurable: true,
      value: (address: string) => list.push(address),
    });
  // A page still leaving when its screen goes calls the trip off; the test's
  // page never leaves, so the call has nothing to stop.
  Object.defineProperty(window, "stop", {
    configurable: true,
    value: () => undefined,
  });
});

afterEach(settle);

/** The page for one address, drawn in the DOM. */
async function drawPage(search: string): Promise<void> {
  const { OAuthAuthorizeScreen } =
    await import("../../../screens/account/oauth-authorize-screen");
  await act(async () => {
    render(
      createElement(SharedUiThemeProvider, {
        theme: paletteUiTheme("light"),
        children: createElement(OAuthAuthorizeScreen, { search }),
      }),
    );
    await setImmediate();
  });
}

/** Press one control, and let what it started settle. */
async function press(control: string): Promise<void> {
  await act(async () => {
    fireEvent.click(screen.getByTestId(control));
    await setImmediate();
  });
}

/** The page's one heading. */
function heading(): string | null {
  return screen.getByRole("heading", { level: 1 }).textContent;
}

test("Allow sends a CLI's browser to its loopback with the code, and stays busy", async () => {
  boundary.issueAuthorization = () => Promise.resolve("c0de");
  await drawPage(request("mokly-cli", "projects:read publish"));
  await press("allow");
  assert.equal(boundary.sent.length, 1);
  assert.equal(boundary.sent[0].scope, "projects:read publish");
  assert.deepEqual(sent.assigned, [loopback + "?code=c0de&state=xyz"]);
  // The write ends when the page has gone, so its control waits until then.
  assert.equal(screen.getByTestId("allow").getAttribute("aria-busy"), "true");
});

test("the desktop app gets its code, and Open Mokly hands it over again", async () => {
  boundary.issueAuthorization = () => Promise.resolve("c0de");
  await drawPage(request("mokly-desktop", "account:read keys:write"));
  assert.equal(heading(), "Sign in to the Mokly app");
  await press("allow");
  const handed = "mokly://auth/desktop/callback?code=c0de&state=xyz";
  assert.deepEqual(sent.assigned, [handed]);
  assert.equal(heading(), "Continue in the Mokly app");
  await press("open-mokly");
  assert.deepEqual(sent.assigned, [handed, handed]);
});

test("Cancel hands the desktop app its refusal and keeps the page, so a later Allow still signs it in", async () => {
  boundary.issueAuthorization = () => Promise.resolve("c0de");
  await drawPage(request("mokly-desktop", "account:read keys:write"));
  await press("cancel");
  const refused = "mokly://auth/desktop/callback?error=access_denied&state=xyz";
  assert.deepEqual(sent.assigned, [refused]);
  assert.equal(heading(), "Sign in to the Mokly app");
  assert.deepEqual(boundary.sent, []);
  await press("allow");
  assert.deepEqual(sent.assigned, [
    refused,
    "mokly://auth/desktop/callback?code=c0de&state=xyz",
  ]);
  assert.equal(heading(), "Continue in the Mokly app");
});

test("a code issued after Cancel is never handed on", async () => {
  const issued = Promise.withResolvers<string>();
  boundary.issueAuthorization = () => issued.promise;
  await drawPage(request("mokly-cli", "publish"));
  await press("allow");
  await press("cancel");
  const refused = loopback + "?error=access_denied&state=xyz";
  assert.deepEqual(sent.assigned, [refused]);
  await act(async () => {
    issued.resolve("c0de");
    await setImmediate();
  });
  assert.deepEqual(sent.assigned, [refused]);
});

test("a refused request goes back to its redirect at once, asking for nothing", async () => {
  await drawPage(request("mokly-cli", "publish keys:write"));
  assert.deepEqual(sent.replaced, [
    loopback + "?error=invalid_scope&state=xyz",
  ]);
  assert.equal(heading(), "This link isn’t valid");
  assert.deepEqual(boundary.sent, []);
});

test("a request from an unknown client sends nothing anywhere", async () => {
  await drawPage(
    request("mokly-cli", "publish").replace("mokly-cli", "other-cli"),
  );
  assert.equal(heading(), "This link isn’t valid");
  assert.equal(
    screen.getByRole("alert").textContent,
    "Start again from the Mokly CLI or app.",
  );
  assert.deepEqual(sent, { assigned: [], replaced: [] });
  assert.deepEqual(boundary.sent, []);
});
