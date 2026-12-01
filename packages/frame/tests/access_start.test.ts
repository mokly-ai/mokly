import assert from "node:assert/strict";
import test from "node:test";

import { accessWorkerPath } from "../src/access/paths.js";
import { tokenStorageFailed, tokenStored } from "../src/access/worker_ack.js";

import { deferred } from "./access_adapter_fixture.js";
import { host, html, origin, startPage } from "./access_start_fixture.js";

const token =
  '{ "channel": "mokly-frame-access", "version": 1, "type": "token", "token": "secret", "expiresAt": 8 }';

function requestPacket(controlled: boolean) {
  return {
    data: JSON.stringify({
      channel: "mokly-frame-access",
      version: 1,
      type: "request",
      controlled,
    }),
    origin: host,
  };
}
test("the start document has only its inline script and stays inert without one foreign host", () => {
  assert.match(
    html,
    /^<!doctype html><html><head><meta charset="utf-8"><\/head><body><script>[^]*<\/script><\/body><\/html>\s*$/u,
  );
  assert.equal(html.match(/<script[ >]/gu)?.length, 1);
  for (const query of [
    "",
    "?mokly-host=null",
    "?mokly-host=https://frames.test",
    "?mokly-host=https://app.test&mokly-host=https://app.test",
  ]) {
    const page = startPage({ query });
    page.send(token);
    assert.deepEqual(page.reports, [], query);
    assert.deepEqual(page.requests, [], query);
  }
});

test("the start page trusts one parent token and reloads after load when cookies work", async () => {
  const page = startPage({ status: 200 });
  assert.deepEqual(page.reports, [requestPacket(false)]);
  page.send(token, "https://wrong.test");
  page.send(token, host, {});
  page.send(token, host, undefined, [{}]);
  page.send(token.replace("secret", "two words"));
  assert.deepEqual(page.requests, []);
  page.send(token);
  page.send(token);
  await page.loadListener;
  assert.deepEqual(page.requests, [
    {
      href: page.href,
      init: {
        mode: "same-origin",
        credentials: "same-origin",
        cache: "no-store",
      },
    },
  ]);
  assert.deepEqual(page.registrations, []);
  assert.deepEqual(page.steps, ["request"]);
  page.load();
  await page.outcome;
  assert.deepEqual(page.steps, ["request", "reload", "location.reload"]);
  assert.deepEqual(
    page.reports.map(({ origin }) => origin),
    [host, host],
  );
});

test("the start page waits for the active worker to confirm storage before reloading", async () => {
  const page = startPage({ controlled: true });
  assert.deepEqual(page.reports, [requestPacket(true)]);
  page.load();
  page.send(token);
  await page.registration;
  assert.deepEqual(page.requests[0]?.init.headers, { Authorization: "" });
  assert.deepEqual(page.registrations, [
    { path: accessWorkerPath, init: { scope: "/" } },
  ]);
  assert.deepEqual(page.handOff, []);
  page.state("activated");
  await page.postedToken;
  assert.deepEqual(page.handOff, [token]);
  page.ack(tokenStored, false);
  assert.deepEqual(page.steps, ["request"]);
  page.ack(tokenStored);
  await page.outcome;
  assert.deepEqual(page.steps, ["request", "reload", "location.reload"]);
});

test("a successful cookie check waits for the controlling access worker to unregister before reloading", async () => {
  const removal = deferred<boolean>();
  const page = startPage({
    status: 200,
    controlled: true,
    unregister: () => removal.promise,
  });
  page.load();
  page.send(token);
  await Promise.race([page.unregistration, page.outcome]);
  assert.deepEqual(page.steps, ["request", "unregister access worker"]);
  assert.deepEqual(page.requests[0]?.init.headers, { Authorization: "" });
  assert.deepEqual(page.registrations, []);
  assert.deepEqual(page.handOff, []);
  removal.resolve(true);
  await page.outcome;
  assert.deepEqual(page.steps, [
    "request",
    "unregister access worker",
    "reload",
    "location.reload",
  ]);
});

test("the start page reloads when unregistration fails or rejects", async () => {
  for (const unregister of [
    async () => false,
    () => Promise.reject(new Error("Unregistration refused")),
  ]) {
    const page = startPage({ status: 200, controlled: true, unregister });
    page.load();
    page.send(token);
    await page.outcome;
    assert.deepEqual(page.steps, [
      "request",
      "unregister access worker",
      "reload",
      "location.reload",
    ]);
  }
});

test("the start page leaves another controlling worker registered", async () => {
  const page = startPage({
    status: 200,
    controlled: true,
    scriptURL: `${origin}/catalogue-worker.js`,
  });
  assert.deepEqual(page.reports, [requestPacket(false)]);
  page.load();
  page.send(token);
  await page.outcome;
  assert.deepEqual(page.steps, ["request", "reload", "location.reload"]);
});

test("the start page reports registration, hand-off and storage failures", async () => {
  for (const options of [
    { registrationFails: true },
    { handOffFails: true },
    {},
  ]) {
    const page = startPage(options);
    page.send(token);
    await page.registration;
    page.state("activated");
    if (!options.registrationFails && !options.handOffFails) {
      await page.postedToken;
      page.ack(tokenStorageFailed);
    }
    await page.outcome;
    assert.deepEqual(page.steps, ["request", "unavailable"]);
  }
});
