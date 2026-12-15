import assert from "node:assert/strict";
import { test } from "node:test";

import { EVENTS_PATH, LIVE_PATH } from "../src/catalogue/delivery_paths.js";
import {
  serveLiveSource,
  type ViewerLiveRead,
  type ViewerLiveTransport,
} from "../src/index.js";
import { loadLiveIndex } from "../src/viewer/embedded_live_reads.js";
import { embeddedDataSource } from "../src/viewer/index_source.js";

import { flush } from "./data_fakes.js";
import {
  fakeEmbeddedServe,
  INDEX_URL,
  json,
  PREVIEW_PATH,
  reply,
  SERVE_ORIGIN,
} from "./embedded_serve.js";

for (const path of ["fetch", "transport"] as const) {
  test(`live JSON follows a same-origin index redirect through ${path}`, async () => {
    const serve = fakeEmbeddedServe();
    const final = new URL("/live-catalogue.json", SERVE_ORIGIN);
    serve.responses.set(INDEX_URL, () =>
      reply(new URL(INDEX_URL), 302, undefined, "text/plain", {
        location: final.pathname,
      }),
    );
    serve.responses.set(final.href, () => json(final, serve.index));
    const { index, root } = await loadLiveIndex(
      {
        baseUrl: SERVE_ORIGIN,
        fetch: serve.fetch,
        ...(path === "transport"
          ? { getTransport: () => serve.transport }
          : {}),
      },
      INDEX_URL,
      new AbortController().signal,
    );
    assert.equal(index.deploymentId, serve.index.deploymentId);
    assert.equal(root.href, `${SERVE_ORIGIN}/`);
    assert.deepEqual(
      serve.requests.map(({ url }) => url.href),
      [INDEX_URL, final.href],
    );
  });
}

test("live JSON refuses a response with no final URL", async () => {
  const serve = fakeEmbeddedServe();
  const noUrl = () => Promise.resolve(Response.json(serve.index));
  for (const getTransport of [() => noUrl, undefined]) {
    await assert.rejects(
      loadLiveIndex(
        {
          baseUrl: SERVE_ORIGIN,
          fetch: noUrl,
          ...(getTransport ? { getTransport } : {}),
        },
        INDEX_URL,
        new AbortController().signal,
      ),
      { name: "DeliveryFetchError" },
    );
  }
});

function liveSource(
  serve: ReturnType<typeof fakeEmbeddedServe>,
  transport?: ViewerLiveTransport,
) {
  const root = new URL(SERVE_ORIGIN);
  const { live } = embeddedDataSource(
    INDEX_URL,
    { index: serve.index, root },
    serve.detailUrl,
    { deploymentChanged() {}, detailFailed() {} },
    { live: serveLiveSource({ origin: root }), getTransport: () => transport },
  );
  assert.ok(live);
  return live;
}

test("the live preview expiry check uses the transport and refuses another origin", async (t) => {
  const serve = fakeEmbeddedServe();
  serve.goLive();
  t.after(serve.install());
  const reads: ViewerLiveRead[] = [];
  const url = new URL(PREVIEW_PATH, SERVE_ORIGIN);
  const live = liveSource(serve, async (read) => {
    reads.push(read);
    return reply(url, 410);
  });
  const signal = new AbortController().signal;
  assert.equal(await live.previewExpired(url.href, signal), true);
  assert.equal(
    await live.previewExpired("https://elsewhere.example/edited.html", signal),
    false,
  );
  assert.deepEqual(
    reads.map(({ url, kind }) => [url.href, kind]),
    [[url.href, "preview"]],
  );
  assert.deepEqual(serve.requests, []);
});

test("one streaming fetch owner backs off, resets on open, and cancels on close", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const serve = fakeEmbeddedServe();
  serve.goLive();
  t.after(serve.install());
  const url = new URL(EVENTS_PATH, SERVE_ORIGIN);
  const reads: ViewerLiveRead[] = [];
  let accepting = false;
  const live = liveSource(serve, async (read) => {
    reads.push(read);
    return accepting
      ? serve.fetch(read.url, { signal: read.signal })
      : reply(read.url, 503);
  });
  const messages: [number, string][] = [];
  let outages = 0;
  const close = live.subscribe({
    message: (revision, deploymentId) =>
      messages.push([revision, deploymentId]),
    unavailable: () => {
      outages += 1;
    },
  });
  t.after(close);
  await flush();
  assert.deepEqual(
    reads.map(({ kind, url }) => [kind, url.href]),
    [["events", url.href]],
  );
  for (const delay of [1_000, 2_000, 4_000, 8_000, 16_000, 30_000, 30_000]) {
    const count: number = reads.length;
    t.mock.timers.tick(delay - 1);
    assert.equal(reads.length, count);
    t.mock.timers.tick(1);
    await flush();
    assert.equal(reads.length, count + 1);
  }
  assert.equal(outages, 1);
  accepting = true;
  t.mock.timers.tick(30_000);
  await flush();
  const opened = serve.streams.at(-1);
  assert.ok(opened);
  opened.close();
  await flush();
  const count = reads.length;
  t.mock.timers.tick(999);
  assert.equal(reads.length, count);
  t.mock.timers.tick(1);
  await flush();
  assert.equal(
    reads.length,
    count + 1,
    "a normal close retries after one second",
  );
  const stream = serve.streams.at(-1);
  assert.ok(stream && stream !== opened);
  const deployment = "a".repeat(64);
  stream.write(": keepalive\r\n\r\nid: 3\r");
  stream.write(`\ndata: ${deployment}\r\n\r\n`);
  await flush();
  assert.deepEqual(messages, [[3, deployment]]);
  close();
  await flush();
  assert.equal(stream.closed, true);
  assert.equal(reads.at(-1)?.signal.aborted, true);
  t.mock.timers.tick(30_000);
  assert.equal(reads.length, count + 1);
});

test("the live transport refuses stream and descriptor responses from another origin", async (t) => {
  const serve = fakeEmbeddedServe();
  serve.goLive();
  t.after(serve.install());
  const live = liveSource(serve, async ({ url }) =>
    reply(
      new URL(url.pathname, "https://elsewhere.example"),
      200,
      "{}",
      url.pathname === `/${LIVE_PATH}`
        ? "application/json"
        : "text/event-stream",
    ),
  );
  const messages: number[] = [];
  let outages = 0;
  t.after(
    live.subscribe({
      message: (revision) => messages.push(revision),
      unavailable: () => {
        outages += 1;
      },
    }),
  );
  await assert.rejects(live.loadDescriptor(new AbortController().signal), {
    name: "DeliveryFetchError",
  });
  await flush();
  assert.deepEqual(messages, []);
  assert.equal(outages, 1);
});
