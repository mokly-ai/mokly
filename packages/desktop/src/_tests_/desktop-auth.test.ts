import assert from "node:assert/strict";
import test from "node:test";

import { createDesktopAuth } from "../desktop-auth.js";
import { DesktopOAuthError, desktopOAuth } from "../oauth.js";

const first = {
  access_token: "mka_" + "a".repeat(64),
  refresh_token: "mkr_" + "b".repeat(64),
  expires_in: 3_600,
};
const next = {
  access_token: "mka_" + "c".repeat(64),
  refresh_token: "mkr_" + "d".repeat(64),
  expires_in: 3_600,
};
const code = "e".repeat(64);
const verifier = "f".repeat(64);

test("a relaunch rotates the saved refresh token once and sign-out revokes the replacement", async () => {
  let saved: string | null = null;
  const sent: { path: string; body: URLSearchParams }[] = [];
  const net = desktopOAuth("https://api.test", async (url, request) => {
    assert.equal(request.method, "POST");
    assert.equal(request.credentials, "omit");
    assert.equal(
      new Headers(request.headers).get("origin"),
      "mokly-app://desktop",
    );
    assert.ok(new Headers(request.headers).get("x-request-id"));
    assert.ok(request.body instanceof URLSearchParams);
    const path = new URL(url).pathname;
    const body = request.body;
    sent.push({ path, body });
    if (path === "/v1/oauth/revoke") return new Response(null, { status: 200 });
    if (body.get("grant_type") === "authorization_code")
      return Response.json({ ...first, token_type: "Bearer" });
    return Response.json({ ...next, token_type: "Bearer" });
  });
  const open = () =>
    createDesktopAuth({
      ...net,
      store: {
        async read() {
          return saved;
        },
        async write(token) {
          saved = token;
        },
        async clear() {
          saved = null;
        },
      },
      now: () => 0,
      warn: assert.fail,
    });
  const initial = open();
  await initial.exchangeCode(code, verifier);
  assert.equal(saved, first.refresh_token);
  assert.equal(await initial.accessToken(), first.access_token);
  assert.equal(sent.length, 1);

  const reopened = open();
  assert.deepEqual(
    await Promise.all([reopened.accessToken(), reopened.accessToken()]),
    [next.access_token, next.access_token],
  );
  assert.equal(saved, next.refresh_token);
  await reopened.signOut();
  assert.equal(saved, null);
  assert.equal(await reopened.accessToken(), null);
  assert.deepEqual(
    sent.map(({ path, body }) => [path, Object.fromEntries(body)]),
    [
      [
        "/v1/oauth/token",
        {
          grant_type: "authorization_code",
          client_id: "mokly-desktop",
          code,
          code_verifier: verifier,
          redirect_uri: "mokly://auth/desktop/callback",
        },
      ],
      [
        "/v1/oauth/token",
        {
          grant_type: "refresh_token",
          client_id: "mokly-desktop",
          refresh_token: first.refresh_token,
        },
      ],
      [
        "/v1/oauth/revoke",
        {
          client_id: "mokly-desktop",
          token: next.refresh_token,
          token_type_hint: "refresh_token",
        },
      ],
    ],
  );
});

test("an unusable refresh token is cleared only after the API refuses its grant", async () => {
  let saved: string | null = first.refresh_token;
  let refusal = new DesktopOAuthError("unavailable", "network-ref");
  const desktop = createDesktopAuth({
    exchangeCode: async () => assert.fail("no code exchange"),
    refresh: async () => {
      throw refusal;
    },
    revoke: async () => assert.fail("no revocation"),
    store: {
      async read() {
        return saved;
      },
      async write() {
        assert.fail("no stored replacement");
      },
      async clear() {
        saved = null;
      },
    },
    now: () => 0,
    warn: assert.fail,
  });
  await assert.rejects(desktop.accessToken(), refusal);
  assert.equal(saved, first.refresh_token);
  refusal = new DesktopOAuthError("invalid_grant", "expired-ref");
  assert.equal(await desktop.accessToken(), null);
  assert.equal(saved, null);
});

test("an unreadable saved login leaves the desktop signed out and allows a new login", async () => {
  const readFailure = new Error("saved login unreadable");
  const writeFailure = new Error("secure storage unavailable");
  const warnings: unknown[] = [];
  let saved: string | null = "encrypted login";
  const desktop = createDesktopAuth({
    exchangeCode: async () => first,
    refresh: async () => assert.fail("no saved token to refresh"),
    revoke: async () => assert.fail("no revocation"),
    store: {
      async read() {
        throw readFailure;
      },
      async write() {
        throw writeFailure;
      },
      async clear() {
        saved = null;
      },
    },
    now: () => 0,
    warn: (error) => warnings.push(error),
  });

  assert.equal(
    await desktop.accessToken().catch((error: unknown) => error),
    null,
  );
  assert.equal(await desktop.accessToken(), null);
  await desktop.exchangeCode(code, verifier);
  assert.equal(await desktop.accessToken(), first.access_token);
  assert.equal(saved, "encrypted login");
  assert.deepEqual(warnings, [readFailure, writeFailure]);
});
