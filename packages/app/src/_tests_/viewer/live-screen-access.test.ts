import assert from "node:assert/strict";
import { test } from "node:test";

import { confirmScreenAccess } from "../../viewer/live-screen-access";
import type { LiveScreenReads } from "../../viewer/live-screen-access";

const request = { projectId: "project", branchId: "branch" };
const origin = "https://s-branch.catalogues.example";
const indexUrl = origin + "/mokly-viewer/index.json";
const exchangeUrl = origin + "/_access";

function host(
  confirmStatus = 200,
  exchangeResponse = new Response(null, { status: 204 }),
) {
  const calls: unknown[] = [];
  let grant = 0;
  const reads: LiveScreenReads = {
    async issue(request) {
      calls.push(request);
      grant += 1;
      return { grant: "grant-" + grant, exchangeUrl, screensUrl: origin + "/" };
    },
    async fetch(url, init) {
      const { method, credentials, headers, body } = init;
      calls.push({ url: url.href, method, credentials, headers, body });
      return url.href === exchangeUrl
        ? exchangeResponse
        : new Response(null, { status: confirmStatus });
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
  assert.partialDeepStrictEqual(await confirmScreenAccess(request, reads), {
    status: "granted",
    origin,
  });
  assert.deepEqual(calls, [
    issueCall,
    exchangeCall("grant-1"),
    {
      url: indexUrl,
      method: "HEAD",
      credentials: "include",
      headers: undefined,
      body: undefined,
    },
  ]);
});

// Catches the app's own read of the session host, such as serve's build
// state, sent without the screen cookie or past the access's own fetch.
test("the app's own read of the session host sends the screen cookie", async () => {
  const { reads, calls } = host();
  const access = await confirmScreenAccess(request, reads);
  if (access.status !== "granted") throw new Error("granted access");
  const url = new URL("/state.json", origin);
  const answer = await access.read(url, new AbortController().signal);
  assert.equal(answer.status, 200);
  assert.deepEqual(calls.at(-1), {
    url: url.href,
    method: undefined,
    credentials: "include",
    headers: undefined,
    body: undefined,
  });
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
  let canceled = false;
  const body = new ReadableStream({
    cancel: () => {
      canceled = true;
    },
  });
  const { reads, calls } = host(200, new Response(body, { status: 401 }));
  const access = await confirmScreenAccess(request, reads);
  assert.equal(access.status, "refused");
  assert.deepEqual(calls, [issueCall, exchangeCall("grant-1")]);
  assert.equal(canceled, true);
});

test("a view sandbox's live screens take the same grant exchange", async () => {
  const { reads, calls } = host();
  const viewSandbox = { projectId: "project", viewSandboxId: "view" };
  assert.partialDeepStrictEqual(await confirmScreenAccess(viewSandbox, reads), {
    status: "granted",
    origin,
  });
  assert.deepEqual(calls.slice(0, 2), [viewSandbox, exchangeCall("grant-1")]);
});
