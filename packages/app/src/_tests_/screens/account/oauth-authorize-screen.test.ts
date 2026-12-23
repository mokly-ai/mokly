import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";

import { act, screen } from "@testing-library/react";

import type { AuthorizationCode } from "../../../api/types";

import { boundary } from "./oauth-authorize-doubles";
import { drawPage, heading, press, sent } from "./oauth-authorize-page";

/** The approval page of a known client: where each answer sends the browser. */

/** The code that the API issues. */
const issued: AuthorizationCode = {
  code: "c0de",
  iss: "https://api.example.test",
};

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

test("Allow sends a CLI's browser to its loopback with the code, and stays busy", async () => {
  boundary.issueAuthorization = () => Promise.resolve(issued);
  await drawPage(request("mokly-cli", "projects:read publish"));
  await press("allow");
  assert.equal(boundary.sent.length, 1);
  assert.equal(boundary.sent[0].scope, "projects:read publish");
  assert.deepEqual(sent.assigned, [loopback + "?code=c0de&state=xyz"]);
  // The write ends when the page has gone, so its control waits until then.
  assert.equal(screen.getByTestId("allow").getAttribute("aria-busy"), "true");
});

test("the desktop app gets its code, and Open Mokly hands it over again", async () => {
  boundary.issueAuthorization = () => Promise.resolve(issued);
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
  boundary.issueAuthorization = () => Promise.resolve(issued);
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
  const pending = Promise.withResolvers<AuthorizationCode>();
  boundary.issueAuthorization = () => pending.promise;
  await drawPage(request("mokly-cli", "publish"));
  await press("allow");
  await press("cancel");
  const refused = loopback + "?error=access_denied&state=xyz";
  assert.deepEqual(sent.assigned, [refused]);
  await act(async () => {
    pending.resolve(issued);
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

test("a redirect that the client does not own sends nothing anywhere", async () => {
  await drawPage(request("mokly-cli", "publish").replace("callback", "other"));
  assert.equal(heading(), "This link isn’t valid");
  assert.equal(
    screen.getByRole("alert").textContent,
    "Start again from the app that sent you here.",
  );
  assert.deepEqual(sent, { assigned: [], replaced: [] });
  assert.deepEqual(boundary.sent, []);
});
