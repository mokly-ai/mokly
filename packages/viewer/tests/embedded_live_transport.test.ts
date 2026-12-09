import assert from "node:assert/strict";
import { test } from "node:test";

import { serveLiveSource } from "../src/index.js";
import { embeddedDataSource } from "../src/viewer/index_source.js";

import {
  fakeEmbeddedServe,
  INDEX_URL,
  PREVIEW_PATH,
  SERVE_ORIGIN,
} from "./embedded_serve.js";

test("an embedded live preview expiry check sends a credentialed HEAD to Serve", async (t) => {
  const serve = fakeEmbeddedServe();
  serve.goLive();
  t.after(serve.install());
  const root = new URL(SERVE_ORIGIN);
  const { live } = embeddedDataSource(
    INDEX_URL,
    { index: serve.index, root },
    serve.detailUrl,
    { deploymentChanged: () => undefined, detailFailed: () => undefined },
    { credentials: "include", live: serveLiveSource({ origin: root }) },
  );
  const expired = await live?.previewExpired(
    PREVIEW_PATH,
    new AbortController().signal,
  );
  assert.deepEqual(
    serve.requests.map(({ url, method, credentials }) => [
      url.href,
      method,
      credentials,
    ]),
    [[new URL(PREVIEW_PATH, SERVE_ORIGIN).href, "HEAD", "include"]],
  );
  assert.equal(expired, false);
});

test("a closed embedded stream backs off, resets on a message, and reports each outage once", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const serve = fakeEmbeddedServe();
  serve.goLive();
  t.after(serve.install());
  const root = new URL(SERVE_ORIGIN);
  const { live } = embeddedDataSource(
    INDEX_URL,
    { index: serve.index, root },
    serve.detailUrl,
    { deploymentChanged: () => undefined, detailFailed: () => undefined },
    { live: serveLiveSource({ origin: root }) },
  );
  const messages: [number, string][] = [];
  let outages = 0;
  const close = live?.subscribe({
    message: (revision, deploymentId) =>
      messages.push([revision, deploymentId]),
    unavailable: () => (outages += 1),
  });
  if (close) t.after(close);
  assert.equal(serve.streams.length, 1);

  serve.streams[0]?.fail(false);
  t.mock.timers.tick(30_000);
  assert.equal(serve.streams.length, 1, "the browser retries an open stream");
  for (const delay of [1_000, 2_000, 4_000, 8_000, 16_000, 30_000, 30_000]) {
    const count: number = serve.streams.length;
    serve.streams.at(-1)?.fail();
    t.mock.timers.tick(delay - 1);
    assert.equal(serve.streams.length, count);
    t.mock.timers.tick(1);
    assert.equal(serve.streams.length, count + 1);
  }
  assert.equal(outages, 1);
  const deployment = "a".repeat(64);
  serve.streams.at(-1)?.send(3, deployment);
  assert.deepEqual(messages, [[3, deployment]]);
  serve.streams.at(-1)?.fail();
  assert.equal(outages, 2);
  const count = serve.streams.length;
  t.mock.timers.tick(999);
  assert.equal(serve.streams.length, count);
  t.mock.timers.tick(1);
  assert.equal(serve.streams.length, count + 1);
  serve.streams.at(-1)?.fail();
  close?.();
  t.mock.timers.tick(30_000);
  assert.equal(serve.streams.length, count + 1);
});

test("an embedded stream discards a message that comes from another origin", (t) => {
  const serve = fakeEmbeddedServe();
  serve.goLive();
  t.after(serve.install());
  const root = new URL(SERVE_ORIGIN);
  const { live } = embeddedDataSource(
    INDEX_URL,
    { index: serve.index, root },
    serve.detailUrl,
    { deploymentChanged: () => undefined, detailFailed: () => undefined },
    { live: serveLiveSource({ origin: root }) },
  );
  assert.ok(live);
  const messages: number[] = [];
  let outages = 0;
  t.after(
    live.subscribe({
      message: (revision) => messages.push(revision),
      unavailable: () => (outages += 1),
    }),
  );
  const [stream] = serve.streams;
  assert.ok(stream);
  stream.send(2, serve.index.deploymentId, "https://elsewhere.example");
  assert.deepEqual(messages, []);
  assert.equal(outages, 1);
  assert.equal(stream.readyState, stream.CLOSED);
});
