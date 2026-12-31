import assert from "node:assert/strict";
import { test } from "node:test";

import { readAuthorizationRequest } from "../../navigation/oauth-request";
import { outsideAnswer } from "../../navigation/outside-request";
import type { OutsideRequest } from "../../navigation/outside-request";

/**
 * The reading of an outside app's request, under `oauth-outside-apps.md`: the
 * redirects that the page may open, what the app asks for, and the address of
 * each answer.
 */

const api = "https://api.example.test";
const client = "https://capy.example.test/client.json";
const callback = "https://capy.example.test/callback";
const challenge = "_-BU_nrgy23GXDr5th1SCfQ5hR20PQulmXM33xVGaOs";

/** An outside app's request, with each parameter replaced or repeated. */
function read(
  changes: Record<string, string | readonly string[]> = {},
): OutsideRequest | undefined {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries({
    response_type: "code",
    client_id: client,
    redirect_uri: callback,
    state: "xyz",
    code_challenge: challenge,
    code_challenge_method: "S256",
    ...changes,
  }))
    for (const one of typeof value === "string" ? [value] : value)
      query.append(name, one);
  const reading = readAuthorizationRequest(
    "?" + query.toString(),
    "https://app.example.test",
    api,
  );
  return reading.kind === "outside" ? reading.request : undefined;
}

/** The scopes that a request gets, or the error that it is refused with. */
function outcome(changes: Record<string, string | readonly string[]>): string {
  const asked = read(changes)?.asked;
  if (asked === undefined) return "invalid";
  return asked.error ?? asked.input.scope ?? "no scope";
}

test("the page opens only the redirects that an outside app may use", () => {
  const cases: [redirect: string, allowed: boolean][] = [
    [callback, true],
    ["http://127.0.0.1:41926/callback", true],
    ["http://[::1]/callback", true],
    ["http://localhost:8080/callback", true],
    ["cursor://anysphere.cursor-mcp/oauth/callback", true],
    ["http://capy.example.test/callback", false],
    ["http://localhost.example.test/callback", false],
    ["https://person@capy.example.test/callback", false],
    ["https://capy.example.test/callback#part", false],
    ["https://capy.example.test/call back", false],
    ["https://capy.example.test\\callback", false],
    ["https://capy.example.test/" + "a".repeat(2048), false],
    ["cursor:/callback", false],
    ["JavaScript://host/%0Aalert(1)", false],
    ["ms-settings://host/callback", false],
    ["mokly://auth/desktop/callback", false],
  ];
  for (const [redirect, allowed] of cases)
    assert.equal(
      read({ redirect_uri: redirect }) !== undefined,
      allowed,
      redirect,
    );
});

test("an outside app gets the scopes that it names, or all four", () => {
  const all = "projects:read publications:read reviews:read threads:write";
  const cases: [string, Record<string, string | readonly string[]>, string][] =
    [
      ["no scope", {}, all],
      ["an empty scope", { scope: "" }, all],
      ["one of the four", { scope: "reviews:read" }, "reviews:read"],
      ["only reads", { scope: "projects:read agents:write" }, "projects:read"],
      [
        "more than the four",
        { scope: "publish projects:read x" },
        "projects:read",
      ],
      ["only others", { scope: "publish offline_access" }, "invalid_scope"],
      ["the endpoint", { resource: api + "/mcp" }, all],
      ["another resource", { resource: api }, "invalid_target"],
      [
        "a repeated resource",
        { resource: [api + "/mcp", api + "/mcp"] },
        "invalid_request",
      ],
      ["a repeated device label", { device_label: ["a", "b"] }, all],
      ["a short challenge", { code_challenge: "short" }, "invalid_request"],
      [
        "a token response",
        { response_type: "token" },
        "unsupported_response_type",
      ],
    ];
  for (const [name, changes, expected] of cases)
    assert.equal(outcome(changes), expected, name);
});

test("an answer keeps the redirect's own query and names its issuer", () => {
  const request = read({ redirect_uri: callback + "?tenant=a%20b" });
  assert.ok(request);
  assert.equal(
    outsideAnswer(request, { code: "c0de", iss: api }).href,
    callback +
      "?tenant=a%20b&code=c0de&iss=https%3A%2F%2Fapi.example.test&state=xyz",
  );
});
