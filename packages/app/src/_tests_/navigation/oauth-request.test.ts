import assert from "node:assert/strict";
import { test } from "node:test";

import {
  allowedAnswer,
  cancelledAnswer,
  readAuthorizationRequest,
} from "../../navigation/oauth-request";
import type {
  AuthorizationReading,
  AuthorizationRequest,
} from "../../navigation/oauth-request";

/**
 * The approval page's reading of its address, under the request rules of
 * `oauth-server.md`: the invalid state for an unknown client or redirect,
 * every other request error sent back to the redirect, and a request the
 * reader can allow.
 */

const app = "https://app.example.test";
const api = "https://api.example.test";
const loopback = "http://127.0.0.1:41926/callback";
const challenge = "_-BU_nrgy23GXDr5th1SCfQ5hR20PQulmXM33xVGaOs";

/** A CLI request, with each parameter replaced, repeated or left out. */
function cliRequest(
  changes: Record<string, string | readonly string[] | undefined> = {},
): string {
  const values: Record<string, string | readonly string[] | undefined> = {
    response_type: "code",
    client_id: "mokly-cli",
    redirect_uri: loopback,
    scope: "projects:read publications:read publish",
    state: "xyz",
    code_challenge: challenge,
    code_challenge_method: "S256",
    device_label: "cal-macbook",
    ...changes,
  };
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(values)) {
    if (value === undefined) continue;
    for (const one of typeof value === "string" ? [value] : value)
      query.append(name, one);
  }
  return "?" + query.toString();
}

/** The request of an address that the reader can allow. */
function allowable(search: string): AuthorizationRequest {
  const reading = readAuthorizationRequest(search, app, api);
  assert.ok(reading.kind === "valid", "the request reads as " + reading.kind);
  return reading.request;
}

/** What a refused request answers, or why it answered something else. */
function refusal(reading: AuthorizationReading): string {
  return reading.kind === "refused" ? reading.answer.href : reading.kind;
}

test("a CLI request names its client, its scopes and what Allow sends", () => {
  const request = allowable(cliRequest());
  assert.equal(request.client.name, "Mokly CLI");
  assert.deepEqual(request.scopes, [
    "projects:read",
    "publications:read",
    "publish",
  ]);
  assert.deepEqual(request.input, {
    client_id: "mokly-cli",
    response_type: "code",
    redirect_uri: loopback,
    scope: "projects:read publications:read publish",
    state: "xyz",
    code_challenge: challenge,
    code_challenge_method: "S256",
    device_label: "cal-macbook",
  });
  assert.equal(
    allowedAnswer(request, app, "c0de")?.href,
    loopback + "?code=c0de&state=xyz",
  );
  assert.equal(
    cancelledAnswer(request, app)?.href,
    loopback + "?error=access_denied&state=xyz",
  );
});

test("a CLI without a browser is answered on the code page of this app", () => {
  const request = allowable(cliRequest({ redirect_uri: app + "/oauth/code" }));
  assert.equal(
    allowedAnswer(request, app, "c0de")?.href,
    app + "/oauth/code?code=c0de&state=xyz",
  );
});

test("the desktop app's one redirect may go unnamed", () => {
  const request = allowable(
    cliRequest({
      client_id: "mokly-desktop",
      redirect_uri: undefined,
      scope: "account:read keys:write",
      device_label: undefined,
    }),
  );
  assert.equal(request.client.name, "Mokly app");
  assert.equal(request.input.redirect_uri, undefined);
  assert.equal(request.input.device_label, undefined);
  assert.equal(
    allowedAnswer(request, app, "c0de")?.href,
    "mokly://auth/desktop/callback?code=c0de&state=xyz",
  );
});

test("an unknown client or redirect has nowhere to answer, so it is invalid", () => {
  const cases: Record<string, string> = {
    "no client": cliRequest({ client_id: undefined }),
    "an outside app with no redirect": cliRequest({
      client_id: "other-cli",
      redirect_uri: undefined,
    }),
    "a repeated client": cliRequest({ client_id: ["mokly-cli", "mokly-cli"] }),
    "no redirect for a client with two": cliRequest({
      redirect_uri: undefined,
    }),
    "a redirect that no outside app may use": cliRequest({
      client_id: "other-cli",
      redirect_uri: "javascript://host/%0Aalert(1)",
    }),
    "a repeated redirect": cliRequest({ redirect_uri: [loopback, loopback] }),
    "another loopback host": cliRequest({
      redirect_uri: "http://localhost:41926/callback",
    }),
    "a port beyond the range": cliRequest({
      redirect_uri: "http://127.0.0.1:70000/callback",
    }),
    "the code page of another origin": cliRequest({
      redirect_uri: "https://other.example.test/oauth/code",
    }),
    "another redirect for the desktop app": cliRequest({
      client_id: "mokly-desktop",
      redirect_uri: "mokly://elsewhere",
    }),
  };
  for (const [name, search] of Object.entries(cases))
    assert.equal(
      readAuthorizationRequest(search, app, api).kind,
      "invalid",
      name,
    );
});

test("every other request error goes back to the redirect with the state", () => {
  const back = (error: string, state = "&state=xyz") =>
    loopback + "?error=" + error + state;
  const cases: [string, string, string][] = [
    [
      "no challenge",
      cliRequest({ code_challenge: undefined }),
      back("invalid_request"),
    ],
    [
      "a short challenge",
      cliRequest({ code_challenge: challenge.slice(1) }),
      back("invalid_request"),
    ],
    [
      "a plain method",
      cliRequest({ code_challenge_method: "plain" }),
      back("invalid_request"),
    ],
    [
      "no response type",
      cliRequest({ response_type: undefined }),
      back("invalid_request"),
    ],
    [
      "a repeated device label",
      cliRequest({ device_label: ["a", "b"] }),
      back("invalid_request"),
    ],
    [
      "a state with a control character",
      cliRequest({ state: "x\ny" }),
      loopback + "?error=invalid_request&state=x%0Ay",
    ],
    [
      "a repeated state",
      cliRequest({ state: ["one", "two"] }),
      back("invalid_request", ""),
    ],
    [
      "a token response",
      cliRequest({ response_type: "token" }),
      back("unsupported_response_type"),
    ],
    ["no scope", cliRequest({ scope: undefined }), back("invalid_scope")],
    [
      "an unknown scope",
      cliRequest({ scope: "publish everything" }),
      back("invalid_scope"),
    ],
    [
      "a scope beyond the client",
      cliRequest({ scope: "publish keys:write" }),
      back("invalid_scope"),
    ],
    [
      "an empty scope between two",
      cliRequest({ scope: "publish  builds:read" }),
      back("invalid_scope"),
    ],
    [
      "the resource of an outside app",
      cliRequest({ resource: api + "/mcp" }),
      back("invalid_target"),
    ],
  ];
  for (const [name, search, answer] of cases)
    assert.equal(
      refusal(readAuthorizationRequest(search, app, api)),
      answer,
      name,
    );
});
