import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";

import { readHandoff } from "../../../../desktop/src/handoff";
import { oauthAuthorizationReturn } from "../../api/oauth_clients";
import { callbackLandings } from "../../navigation/callback-input";
import {
  challengeFor,
  connectChallenge,
  connectDesktopAddress,
  createVerifier,
  desktopGrantAddress,
  desktopVerifierKey,
  keptDesktopSignIn,
  reusableGrant,
  storeDesktopSignIn,
  takeDesktopSignIn,
} from "../../navigation/desktop-sign-in";
import { memoryStorage, withRandomBytes, withWindow } from "../page-window";
import { repositoryRoot } from "../root";

/** The verifier and challenge pair the API's own tests exchange. */
const apiVerifier = "a".repeat(64);
const apiChallenge = "_-BU_nrgy23GXDr5th1SCfQ5hR20PQulmXM33xVGaOs";

test("a verifier is 32 random bytes written as 64 lowercase hex digits", async () => {
  await withRandomBytes(0xab, async () => {
    assert.equal(createVerifier(), "ab".repeat(32));
  });
  const verifiers = [createVerifier(), createVerifier()];
  for (const verifier of verifiers) assert.match(verifier, /^[0-9a-f]{64}$/);
  assert.notEqual(verifiers[0], verifiers[1]);
});

test("the challenge is the unpadded base64url SHA-256 of the verifier's text", async () => {
  // RFC 7636, appendix B, and the pair the API's own tests exchange.
  assert.equal(
    await challengeFor("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"),
    "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
  );
  assert.equal(await challengeFor(apiVerifier), apiChallenge);
});

test("the window keeps one verifier and destination in its tab, and gives them up once", () => {
  const sessionStorage = memoryStorage();
  const attempt = {
    verifier: apiVerifier,
    returnTo: "/acme/website?branch=topic%2Fwork",
  };
  withWindow({ sessionStorage }, () => {
    assert.equal(keptDesktopSignIn(), undefined);
    storeDesktopSignIn({ verifier: "b".repeat(64), returnTo: "/new" });
    storeDesktopSignIn(attempt);
    assert.deepEqual(keptDesktopSignIn(), attempt);
    assert.deepEqual(keptDesktopSignIn(), attempt);
    assert.deepEqual(takeDesktopSignIn(), attempt);
    assert.equal(takeDesktopSignIn(), undefined);
    assert.equal(keptDesktopSignIn(), undefined);

    for (const stored of ["A".repeat(64), "a".repeat(63), "", "a b"]) {
      sessionStorage.setItem(
        desktopVerifierKey,
        JSON.stringify({ ...attempt, verifier: stored }),
      );
      assert.equal(takeDesktopSignIn(), undefined, stored);
      assert.equal(sessionStorage.getItem(desktopVerifierKey), null, stored);
    }
  });
  withWindow({ sessionStorage: memoryStorage(true) }, () => {
    assert.doesNotThrow(() => storeDesktopSignIn(attempt));
    assert.equal(takeDesktopSignIn(), undefined);
  });
  withWindow(undefined, () => assert.equal(takeDesktopSignIn(), undefined));
});

test("the connect page carries the challenge and the entry screen's destination", () => {
  assert.equal(
    connectDesktopAddress(apiChallenge, "/acme/website?branch=topic%2Fwork"),
    "/connect/desktop?challenge=" +
      apiChallenge +
      "&returnTo=%2Facme%2Fwebsite%3Fbranch%3Dtopic%252Fwork",
  );
  // An entry screen with no destination holds the dashboard, which the API
  // restores for a grant requested without one.
  assert.equal(
    connectDesktopAddress(apiChallenge, "/dashboard"),
    "/connect/desktop?challenge=" + apiChallenge,
  );
});

test("the connect page reads exactly one challenge of 43 base64url characters", () => {
  assert.equal(connectChallenge("?challenge=" + apiChallenge), apiChallenge);
  assert.equal(
    connectChallenge("?returnTo=%2Fdashboard&challenge=" + apiChallenge),
    apiChallenge,
  );
  for (const search of [
    "",
    "?challenge=",
    "?challenge=" + apiChallenge + "&challenge=" + apiChallenge,
    "?challenge=" + apiChallenge.slice(1),
    "?challenge=" + apiChallenge + "A",
    "?challenge=" + apiChallenge.slice(1) + "=",
    "?challenge=" + apiChallenge.slice(1) + "%2B",
    "?verifier=" + apiChallenge,
  ]) {
    assert.equal(connectChallenge(search), undefined, search);
  }
});

test("the legacy grant address uses the app's own scheme while the shell accepts its OAuth return", async () => {
  const manifest = JSON.parse(
    await readFile(path.join(repositoryRoot, "packages/app/app.json"), "utf8"),
  ) as { expo: { scheme: string } };
  const grant = "0123456789abcdef".repeat(4);
  const handoff = desktopGrantAddress(grant);
  assert.equal(handoff, "mokly://auth/desktop/callback#grant=" + grant);

  const address = new URL(handoff);
  assert.equal(address.protocol, manifest.expo.scheme + ":");
  assert.equal(
    "/" + address.host + address.pathname,
    callbackLandings.desktop.route,
  );
  assert.equal(address.search, "");
  assert.deepEqual(
    [...new URLSearchParams(address.hash.slice(1))],
    [["grant", grant]],
  );
  assert.equal(readHandoff(handoff), undefined);
  const answer = oauthAuthorizationReturn(
    { client_id: "mokly-desktop" },
    "https://app.test",
    { code: grant },
  );
  assert.equal(answer?.protocol, manifest.expo.scheme + ":");
  assert.deepEqual(readHandoff(answer?.href ?? ""), {
    query: "code=" + grant,
    code: grant,
  });
});

test("a held grant is handed over again only until it expires", () => {
  const held = { grant: "c".repeat(64), expiresAt: "2026-11-06T12:05:00Z" };
  const expiry = Date.parse("2026-11-06T12:05:00Z");
  assert.equal(reusableGrant(undefined, expiry - 1), false);
  assert.equal(reusableGrant(held, expiry - 1), true);
  assert.equal(reusableGrant(held, expiry), false);
  assert.equal(reusableGrant(held, expiry + 1), false);
  assert.equal(
    reusableGrant({ ...held, expiresAt: "not a time" }, expiry - 1),
    false,
  );
});
