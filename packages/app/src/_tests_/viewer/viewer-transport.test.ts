import assert from "node:assert/strict";
import { test } from "node:test";

import type { ViewerRead } from "@mokly/viewer";

import { catalogueReads } from "../../viewer/catalogue-source.web";

const address =
  "https://p-publication.example/mokly-viewer/diffs/generations/published/snapshots/before/home.html";

function host(statuses: number[], renew = async () => {}) {
  const answers = statuses.map((status) => {
    const response = new Response(null, { status });
    Object.defineProperty(response, "url", { value: address });
    return response;
  });
  const calls: { url: string; init: RequestInit }[] = [];
  let exchanges = 0;
  const reads = catalogueReads(async (url, init) => {
    const answer = answers[calls.length];
    calls.push({ url: url.href, init });
    assert.ok(answer, "the host received an extra read");
    return answer;
  });
  const transport = reads.viewerTransport(async () => {
    exchanges += 1;
    await renew();
  });
  const controller = new AbortController();
  const read: ViewerRead = {
    kind: "comparison",
    url: new URL(address),
    signal: controller.signal,
  };
  return {
    answers,
    calls,
    controller,
    read,
    transport,
    exchanges: () => exchanges,
  };
}

test("a private viewer read that succeeds sends the cookie and needs no renewal", async () => {
  const { answers, calls, read, transport, exchanges } = host([200]);
  assert.equal(await transport(read), answers[0]);
  assert.equal(exchanges(), 0);
  assert.deepEqual(calls, [
    { url: address, init: { credentials: "include", signal: read.signal } },
  ]);
});

for (const [name, statuses] of [
  [
    "a private viewer read renews after 401 and returns the repeated response",
    [401, 200],
  ],
  ["a second 401 ends a private viewer read after one renewal", [401, 401]],
] as const) {
  test(name, async () => {
    const { answers, calls, read, transport, exchanges } = host([...statuses]);
    assert.equal(await transport(read), answers[1]);
    assert.equal(exchanges(), 1);
    const request = {
      url: address,
      init: { credentials: "include", signal: read.signal },
    };
    assert.deepEqual(calls, [request, request]);
  });
}

test("a refused viewer renewal fails the read without fetching again", async () => {
  const refusal = new Error("access refused");
  const { calls, read, transport, exchanges } = host([401], async () => {
    throw refusal;
  });
  await assert.rejects(transport(read), (error) => error === refusal);
  assert.equal(exchanges(), 1);
  assert.equal(calls.length, 1);
});

test("an aborted viewer read makes no second request after a shared renewal", async () => {
  const started = Promise.withResolvers<void>();
  const exchange = Promise.withResolvers<void>();
  const { calls, read, transport, controller, exchanges } = host([401], () => {
    started.resolve();
    return exchange.promise;
  });
  const pending = transport(read);
  await Promise.race([pending, started.promise]);
  assert.equal(exchanges(), 1);
  controller.abort();
  exchange.resolve();
  await assert.rejects(pending, { name: "AbortError" });
  assert.equal(calls.length, 1);
});
