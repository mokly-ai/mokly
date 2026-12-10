import assert from "node:assert/strict";
import { test } from "node:test";

import type { ElementMapV1 } from "@mokly/model";

import { elementMapPath } from "../src/catalogue/delivery_paths.js";
import { fetchElementMap } from "../src/catalogue/element_map_fetch.js";
import type { ViewerRead } from "../src/host/types.js";

const baseUrl = "https://example.test";
const requested = new URL(elementMapPath("a".repeat(64)), baseUrl);
const map: ElementMapV1 = {
  schemaVersion: 1,
  count: 0,
  tagChecksum: 2166136261,
  strings: [],
  regions: [],
  rows: [],
};

function response({
  body = JSON.stringify(map),
  status = 200,
  type = "application/json; charset=utf-8",
  url = requested.href,
}: {
  body?: BodyInit;
  status?: number;
  type?: string;
  url?: string;
} = {}): Response {
  const answer = new Response(body, {
    status,
    headers: { "content-type": type },
  });
  Object.defineProperty(answer, "url", { value: url });
  return answer;
}

test("an OK JSON response returns the map and uses the caller's credentials mode", async () => {
  const signal = new AbortController().signal;
  for (const credentials of ["same-origin", "omit"] as const) {
    const requests: unknown[] = [];
    const result = await fetchElementMap(requested, signal, credentials, {
      baseUrl,
      fetch: async (url, init) => {
        requests.push([url, init]);
        return response();
      },
    });
    assert.deepEqual(result, { kind: "map", map });
    assert.deepEqual(requests, [[requested, { signal, credentials }]]);
  }
});

test("a 404 or 410 from the map URL gives its permanent missing status", async () => {
  const signal = new AbortController().signal;
  for (const status of [404, 410] as const) {
    const result = await fetchElementMap(requested, signal, "omit", {
      baseUrl,
      fetch: async () => response({ status, type: "text/html" }),
    });
    assert.deepEqual(result, { kind: "missing", status });
  }
});

test("other status, final URL, and content type failures allow a later read", async () => {
  const signal = new AbortController().signal;
  const responses = [
    ["server error", response({ status: 500 })],
    [
      "another URL on the same origin",
      response({ url: `${requested.href}?v=2` }),
    ],
    [
      "404 on another origin",
      response({ url: "https://other.test/map", status: 404 }),
    ],
    ["missing final URL", response({ url: "" })],
    ["wrong content type", response({ type: "text/html" })],
  ] as const;
  for (const [name, answer] of responses) {
    const result = await fetchElementMap(requested, signal, "omit", {
      baseUrl,
      fetch: async () => answer,
    });
    assert.deepEqual(result, { kind: "retry" }, name);
  }
});

test("rejected map responses cancel their unread bodies", async () => {
  for (const answer of [
    { name: "wrong content type", status: 200, type: "text/html" },
    { name: "kept 404", status: 404, type: "text/html" },
  ]) {
    let cancelled = false;
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array([1]));
      },
      cancel() {
        cancelled = true;
      },
    });
    const result = await fetchElementMap(
      requested,
      new AbortController().signal,
      "omit",
      {
        baseUrl,
        fetch: async () =>
          response({ body, status: answer.status, type: answer.type }),
      },
    );
    assert.deepEqual(
      result,
      answer.status === 404
        ? { kind: "missing", status: 404 }
        : { kind: "retry" },
      answer.name,
    );
    assert.equal(cancelled, true, answer.name);
  }
});

test("an invalid map reports its failed rule", async () => {
  const signal = new AbortController().signal;
  const result = await fetchElementMap(requested, signal, "omit", {
    baseUrl,
    fetch: async () => response({ body: '{"schemaVersion":2}' }),
  });
  assert.deepEqual(result, { kind: "invalid", rule: "version" });
});

test("an oversized stream stops at the first chunk past the byte limit", async () => {
  const signal = new AbortController().signal;
  const chunk = new Uint8Array(1024 * 1024);
  let pulls = 0;
  let cancelled = false;
  const body = new ReadableStream<Uint8Array>(
    {
      pull(controller) {
        if (++pulls <= 65) controller.enqueue(chunk);
        else controller.close();
      },
      cancel() {
        cancelled = true;
      },
    },
    { highWaterMark: 0 },
  );
  const result = await fetchElementMap(requested, signal, "omit", {
    baseUrl,
    fetch: async () => response({ body }),
  });
  assert.deepEqual(result, { kind: "invalid", rule: "size" });
  assert.deepEqual({ pulls, cancelled }, { pulls: 65, cancelled: true });
});

test("a network failure allows a later read", async () => {
  const signal = new AbortController().signal;
  let called = false;
  const result = await fetchElementMap(requested, signal, "omit", {
    baseUrl,
    fetch: async () => {
      called = true;
      throw new TypeError("network failed");
    },
  });
  assert.deepEqual(
    { result, called },
    { result: { kind: "retry" }, called: true },
  );
});

test("an abort while the body is pending rejects and cancels with the abort reason", async () => {
  const controller = new AbortController();
  const reason = new Error("Frame changed");
  let readStarted = () => {};
  const started = new Promise<void>((resolve) => {
    readStarted = resolve;
  });
  let cancelled: unknown;
  const body = new ReadableStream<Uint8Array>(
    {
      pull: () => readStarted(),
      cancel: (reason: unknown) => {
        cancelled = reason;
      },
    },
    { highWaterMark: 0 },
  );
  const read = fetchElementMap(requested, controller.signal, "omit", {
    baseUrl,
    fetch: async () => response({ body }),
  });
  await Promise.race([started, read]);
  controller.abort(reason);
  await assert.rejects(read, (error: unknown) => error === reason);
  assert.equal(cancelled, reason);
});

test("a host transport receives the element-map read and its response passes the same fences", async () => {
  const signal = new AbortController().signal;
  const reads: ViewerRead[] = [];
  const url = new URL(requested);
  const answers = [
    { answer: response(), outcome: { kind: "map", map } },
    {
      answer: response({ url: "https://other.test/map" }),
      outcome: { kind: "retry" },
    },
  ];
  for (const { answer, outcome } of answers) {
    const result = await fetchElementMap(url, signal, "omit", {
      baseUrl,
      fetch: () => assert.fail("fetch must not run with a transport"),
      getTransport: () => async (read) => {
        reads.push({ ...read, url: new URL(read.url) });
        read.url.href = answer.url;
        return answer;
      },
    });
    assert.deepEqual(result, outcome);
  }
  assert.equal(url.href, requested.href);
  assert.deepEqual(reads, [
    { url: requested, signal, kind: "element-map" },
    { url: requested, signal, kind: "element-map" },
  ]);
});

test("a map URL outside the catalogue origin never reaches either transport", async () => {
  const signal = new AbortController().signal;
  const calls: string[] = [];
  const result = await fetchElementMap(new URL(requested), signal, "omit", {
    baseUrl: "https://other.test",
    fetch: async () => {
      calls.push("fetch");
      return response();
    },
    getTransport: () => {
      calls.push("transport");
      return undefined;
    },
  });
  assert.deepEqual({ result, calls }, { result: { kind: "retry" }, calls: [] });
});
