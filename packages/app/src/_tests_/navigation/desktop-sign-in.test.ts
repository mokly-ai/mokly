import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";

import { readHandoff } from "../../../../desktop/src/handoff";
import { oauthAuthorizationReturn } from "../../api/oauth_clients";
import { callbackLandings } from "../../navigation/callback-input";
import {
  challengeFor,
  createVerifier,
  desktopVerifierKey,
  keptDesktopSignIn,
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

test("the OAuth return uses the app scheme and callback path and the shell accepts it", async () => {
  const manifest = JSON.parse(
    await readFile(path.join(repositoryRoot, "packages/app/app.json"), "utf8"),
  ) as { expo: { scheme: string } };
  const code = "0123456789abcdef".repeat(4);
  const address = oauthAuthorizationReturn(
    { client_id: "mokly-desktop" },
    "https://app.test",
    { code },
  );
  assert.ok(address);
  assert.equal(address.protocol, manifest.expo.scheme + ":");
  assert.equal(
    "/" + address.host + address.pathname,
    callbackLandings.desktop.route,
  );
  assert.equal(address.hash, "");
  assert.deepEqual([...address.searchParams], [["code", code]]);
  assert.equal(readHandoff(address.href + "#fragment"), undefined);
  assert.deepEqual(readHandoff(address.href), {
    query: "code=" + code,
    code,
  });
});
