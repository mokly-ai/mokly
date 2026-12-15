import assert from "node:assert/strict";
import { test } from "node:test";

import { fixtureDesktopOrigin } from "./desktop-fixture";
import { shellAuth, shellPage, tabAt, withWindowAsync } from "./page-window";

test("the desktop retries a refused session with a fresh bearer and omits cookies and CSRF", async (t) => {
  const received: Request[] = [];
  const refreshed: (string | undefined)[] = [];
  t.mock.method(globalThis, "fetch", async (request: Request) => {
    received.push(request);
    return Response.json({}, { status: received.length === 1 ? 401 : 200 });
  });
  const { api, mutationHeaders, setCsrfToken } = await import("../api/client");
  setCsrfToken("web-csrf");
  const page = {
    location: shellPage(),
    moklyDesktopAuth: shellAuth({
      async accessToken(rejected) {
        refreshed.push(rejected);
        return { ok: true, value: rejected ? "fresh" : "held" };
      },
    }),
  };
  await withWindowAsync(page, async () => {
    const answered = await api.GET("/v1/session");
    assert.equal(answered.response.status, 200);
    await api.PATCH("/v1/account", {
      params: { header: mutationHeaders() },
      body: { name: "Desktop" },
    });
  });
  await withWindowAsync({ location: tabAt() }, async () => {
    await api.PATCH("/v1/account", {
      params: { header: mutationHeaders() },
      body: { name: "Browser" },
    });
  });

  assert.deepEqual(refreshed, [undefined, "held", undefined]);
  assert.deepEqual(
    received.map((request) => [
      request.method,
      request.credentials,
      request.headers.get("Authorization"),
      request.headers.get("X-CSRF-Token"),
    ]),
    [
      ["GET", "omit", "Bearer held", null],
      ["GET", "omit", "Bearer fresh", null],
      ["PATCH", "omit", "Bearer held", null],
      ["PATCH", "include", null, "web-csrf"],
    ],
  );
  assert.equal(received[2].headers.get("origin"), fixtureDesktopOrigin);
  assert.deepEqual(await received[2].json(), { name: "Desktop" });
});
