import assert from "node:assert/strict";
import { test } from "node:test";

import {
  confirmScreenAccess,
  watchScreenRenewal,
} from "../../viewer/live-screen-access";
import type { LiveScreenReads } from "../../viewer/live-screen-access";

const request = { projectId: "project", branchId: "branch" };
const origin = "https://s-branch.catalogues.example";
const indexUrl = origin + "/mokly-viewer/index.json";
const exchangeUrl = origin + "/_access";

function host(confirmStatus = 200, exchangeStatus = 204) {
  const calls: unknown[] = [];
  let grant = 0;
  const reads: LiveScreenReads = {
    async issue(projectId, branchId) {
      calls.push({ projectId, branchId });
      grant += 1;
      return { grant: "grant-" + grant, exchangeUrl, screensUrl: origin + "/" };
    },
    async fetch(url, init) {
      const { method, credentials, headers, body } = init;
      calls.push({ url: url.href, method, credentials, headers, body });
      return new Response(null, {
        status: url.href === exchangeUrl ? exchangeStatus : confirmStatus,
      });
    },
  };
  return { reads, calls };
}

const issueCall = { projectId: "project", branchId: "branch" };

function exchangeCall(grant: string) {
  return {
    url: exchangeUrl,
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ grant }),
  };
}

test("the app exchanges a screen grant and confirms it at the session index", async () => {
  const { reads, calls } = host();
  assert.deepEqual(await confirmScreenAccess(request, reads), {
    status: "granted",
    origin,
  });
  assert.deepEqual(calls, [
    issueCall,
    exchangeCall("grant-1"),
    {
      url: indexUrl,
      method: undefined,
      credentials: "include",
      headers: undefined,
      body: undefined,
    },
  ]);
});

test("a 401 from the session index blocks access", async () => {
  const { reads } = host(401);
  assert.deepEqual(await confirmScreenAccess(request, reads), {
    status: "blocked",
    origin,
  });
});

test("a 503 from the session index leaves access retryable", async () => {
  const { reads } = host(503);
  const access = await confirmScreenAccess(request, reads);
  assert.equal(access.status, "refused");
});

test("a failed exchange leaves access retryable without reading the index", async () => {
  const { reads, calls } = host(200, 401);
  const access = await confirmScreenAccess(request, reads);
  assert.equal(access.status, "refused");
  assert.deepEqual(calls, [issueCall, exchangeCall("grant-1")]);
});

test("the live grant renews every four minutes and stops when the stage leaves live screens", async () => {
  const { reads, calls } = host();
  let tick: (() => Promise<void>) | undefined;
  const stop = watchScreenRenewal(
    request,
    (state) => assert.fail(state.error.message),
    reads,
    (run, interval) => {
      assert.equal(interval, 240_000);
      tick = run;
      return () => {
        tick = undefined;
      };
    },
  );
  const due = tick;
  assert.ok(due, "The timer has a renewal scheduled.");
  assert.deepEqual(calls, []);
  await due();
  assert.deepEqual(calls, [issueCall, exchangeCall("grant-1")]);
  await due();
  assert.deepEqual(calls, [
    issueCall,
    exchangeCall("grant-1"),
    issueCall,
    exchangeCall("grant-2"),
  ]);
  stop();
  assert.equal(tick, undefined);
  await due();
  assert.equal(calls.length, 4);
});
