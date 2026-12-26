import "../../dom";

import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { setImmediate } from "node:timers/promises";

import { act, cleanup, screen } from "@testing-library/react";

import { ApiError } from "../../../api/errors";
import type { OutsideApp } from "../../../api/types";
import { apiOrigin } from "../../../config";

import { boundary } from "./oauth-authorize-doubles";
import { drawPage, heading, press, sent } from "./oauth-authorize-page";

/**
 * The approval page of an outside app: what it says about the app, and when an
 * answer leaves the page.
 */

const client = "https://capy.example.test/client.json";
const callback = "https://capy.example.test/callback";
const cursor = "cursor://anysphere.cursor-mcp/oauth/callback";
const capy: OutsideApp = {
  name: "Capy",
  host: "capy.example.test",
  verified: false,
};

/** One approval request, as an outside app opens it. */
function request(redirect = callback, scope = "projects:read"): string {
  return (
    "?" +
    new URLSearchParams({
      response_type: "code",
      client_id: client,
      redirect_uri: redirect,
      scope,
      state: "xyz",
      code_challenge: "_-BU_nrgy23GXDr5th1SCfQ5hR20PQulmXM33xVGaOs",
      code_challenge_method: "S256",
    }).toString()
  );
}

/** One refusal of the API. */
function failure(
  code: "not-found" | "unavailable" | "invalid-argument",
  reason: string,
  status: number,
): ApiError {
  return new ApiError({
    code,
    reason,
    status,
    message: reason,
    requestId: "req-1",
  });
}

/** The page's facts, each as its name and its text. */
function facts(): string[][] {
  return screen
    .getAllByRole("term")
    .map((term) => [
      term.textContent ?? "",
      term.nextElementSibling?.textContent ?? "",
    ]);
}

const issuer = "iss=" + encodeURIComponent(apiOrigin) + "&state=xyz";

beforeEach(() => {
  boundary.readOutsideApp = () => Promise.resolve(capy);
  boundary.issueAuthorization = () =>
    Promise.resolve({ code: "c0de", iss: apiOrigin });
});

test("the page marks an unchecked app, and Allow sends the name that it shows", async () => {
  await drawPage(request());
  assert.deepEqual(boundary.reads, [[client, callback]]);
  assert.equal(heading(), "Connect Capy");
  assert.deepEqual(facts(), [
    ["App", "CapyNot verified"],
    ["Sends access to", "capy.example.test"],
    ["Access", "Projects: read"],
  ]);
  await press("allow");
  assert.equal(boundary.sent[0].client_name, "Capy");
  assert.deepEqual(sent.assigned, [callback + "?code=c0de&" + issuer]);
});

test("a checked app stands in the title alone", async () => {
  boundary.readOutsideApp = () => Promise.resolve({ ...capy, verified: true });
  await drawPage(request());
  assert.deepEqual(
    facts().map(([name]) => name),
    ["Sends access to", "Access"],
  );
});

test("an app on this computer keeps the page, which says where to go on", async () => {
  boundary.readOutsideApp = () =>
    Promise.resolve({ name: "Cursor", host: null, verified: false });
  await drawPage(request(cursor));
  assert.deepEqual(facts()[1], ["Sends access to", "An app on this computer"]);
  await press("cancel");
  await press("allow");
  assert.deepEqual(sent.assigned, [
    cursor + "?error=access_denied&" + issuer,
    cursor + "?code=c0de&" + issuer,
  ]);
  assert.equal(heading(), "Continue in Cursor");
  assert.equal(screen.queryByRole("button"), null);
});

test("Try again shows a changed name, and asks for a code only after a new Allow", async () => {
  await drawPage(request());
  boundary.issueAuthorization = () =>
    Promise.reject(failure("invalid-argument", "validation-failed", 400));
  await press("allow");
  boundary.readOutsideApp = () => Promise.resolve({ ...capy, name: "Capy 2" });
  boundary.issueAuthorization = () =>
    Promise.resolve({ code: "c0de", iss: apiOrigin });
  await press("allow");
  assert.equal(heading(), "Connect Capy 2");
  assert.deepEqual(sent.assigned, []);
  await press("allow");
  assert.deepEqual(
    boundary.sent.map((input) => input.client_name),
    ["Capy", "Capy 2"],
  );
  assert.deepEqual(sent.assigned, [callback + "?code=c0de&" + issuer]);
});

test("Try again after a failure sends the approval of an unchanged app at once", async () => {
  await drawPage(request());
  boundary.issueAuthorization = () =>
    Promise.reject(failure("unavailable", "unavailable", 503));
  await press("allow");
  boundary.issueAuthorization = () =>
    Promise.resolve({ code: "c0de", iss: apiOrigin });
  await press("allow");
  assert.deepEqual(
    boundary.sent.map((input) => input.client_name),
    ["Capy", "Capy"],
  );
  assert.deepEqual(sent.assigned, [callback + "?code=c0de&" + issuer]);
});

test("an app that is gone at Try again is invalid", async () => {
  await drawPage(request());
  boundary.issueAuthorization = () =>
    Promise.reject(failure("invalid-argument", "validation-failed", 400));
  await press("allow");
  boundary.readOutsideApp = () =>
    Promise.reject(failure("not-found", "not-found", 404));
  await press("allow");
  assert.equal(heading(), "This link isn’t valid");
  assert.equal(boundary.sent.length, 1);
});

test("a request error waits until the server knows the app and its redirect", async () => {
  const read = Promise.withResolvers<OutsideApp>();
  boundary.readOutsideApp = () => read.promise;
  await drawPage(request(callback, "publish"));
  assert.equal(heading(), "Connect an app");
  assert.deepEqual(sent.replaced, []);
  await act(async () => {
    read.resolve({ ...capy, verified: true });
    await setImmediate();
  });
  assert.deepEqual(sent.replaced, [
    callback + "?error=invalid_scope&" + issuer,
  ]);
});

test("a request error of an unchecked website goes nowhere", async () => {
  await drawPage(request(callback, "publish"));
  assert.equal(heading(), "This link isn’t valid");
  assert.deepEqual(sent, { assigned: [], replaced: [] });
});

test("a request error of an app on this computer goes back to it at once", async () => {
  boundary.readOutsideApp = () =>
    Promise.resolve({ name: "Cursor", host: null, verified: false });
  const loopback = "http://127.0.0.1:4100/callback";
  for (const redirect of [cursor, loopback]) {
    await drawPage(request(redirect, "publish"));
    cleanup();
  }
  assert.deepEqual(
    sent.replaced,
    [cursor, loopback].map(
      (redirect) => redirect + "?error=invalid_scope&" + issuer,
    ),
  );
});

test("a request error of an app that the server does not know goes nowhere", async () => {
  boundary.readOutsideApp = () =>
    Promise.reject(failure("not-found", "not-found", 404));
  await drawPage(request(callback, "publish"));
  assert.equal(heading(), "This link isn’t valid");
  assert.deepEqual(sent, { assigned: [], replaced: [] });
});

test("an app that could not be read offers another read alone", async () => {
  boundary.readOutsideApp = () =>
    Promise.reject(failure("unavailable", "unavailable", 503));
  await drawPage(request());
  assert.equal(heading(), "Connect an app");
  assert.match(
    screen.getByRole("alert").textContent ?? "",
    /^This app couldn’t load.*req-1/,
  );
  assert.equal(screen.queryByTestId("allow"), null);
  boundary.readOutsideApp = () => Promise.resolve(capy);
  await press("read-app-again");
  assert.equal(heading(), "Connect Capy");
});
