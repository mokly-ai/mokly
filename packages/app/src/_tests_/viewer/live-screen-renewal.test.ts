import "../dom";

import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";

import { act } from "@testing-library/react";

import { liveSession, sessionPaths } from "./live-session-fixture";

function timedSession(
  t: TestContext,
  options?: Parameters<typeof liveSession>[1],
) {
  t.mock.timers.enable({ apis: ["Date", "setTimeout", "setInterval"] });
  return liveSession(t, options);
}

test("a hidden live stage skips the four-minute exchange until the tab returns", async (t) => {
  const host = timedSession(t);
  await host.mount();

  await host.tick(239_999);
  await host.showTab("hidden");
  await host.tick(60_000);
  assert.equal(host.grants(), 1);

  await host.showTab("visible");
  assert.equal(host.grants(), 2);
});

test("an early return to the live tab waits for the rest of the cookie interval", async (t) => {
  const host = timedSession(t);
  await host.mount();

  await host.showTab("hidden");
  await host.tick(60_000);
  await host.showTab("visible");
  assert.equal(host.grants(), 1);

  await host.tick(179_999);
  assert.equal(host.grants(), 1);
  await host.tick(1);
  assert.equal(host.grants(), 2);
});

async function hiddenStream(t: TestContext) {
  const confirmation = Promise.withResolvers<void>();
  t.after(() => confirmation.resolve());
  const host = timedSession(t, {
    confirmation: confirmation.promise,
    unauthorizedOnce: [sessionPaths.events],
  });
  const stage = await host.mount();
  await host.showTab("hidden");
  await host.tick(60_000);
  await act(async () => confirmation.resolve());
  const streamReads = () =>
    host.order.filter((path) => path === sessionPaths.events).length;
  assert.equal(streamReads(), 1);
  return { host, stage, streamReads };
}

test("a hidden event stream 401 waits for visibility and retries once", async (t) => {
  const { host, streamReads } = await hiddenStream(t);
  assert.equal(host.grants(), 1);

  await host.showTab("visible");
  assert.equal(host.grants(), 2);
  assert.equal(streamReads(), 2);

  await host.tick(179_999);
  assert.equal(host.grants(), 2);
  await host.tick(60_001);
  assert.equal(host.grants(), 3);
});

test("leaving a live stage aborts its hidden stream renewal", async (t) => {
  const { host, stage, streamReads } = await hiddenStream(t);
  assert.equal(host.grants(), 1);
  await stage.leave();
  await host.showTab("visible");
  await host.tick(240_000);
  assert.equal(host.grants(), 1);
  assert.equal(streamReads(), 1);
});

test("failed live renewals keep the viewer and retry with a visible capped backoff", async (t) => {
  const host = timedSession(t, {
    refusedGrants: [2, 4, 5, 6, 7, 8, 9, 10, 11],
  });
  const stage = await host.mount();
  const shell = stage.shell();
  assert.ok(shell);

  await host.tick(240_000);
  assert.equal(host.grants(), 2);
  assert.ok(stage.shell() === shell, "The viewer stays mounted after refusal");
  await host.tick(999);
  assert.equal(host.grants(), 2);
  await host.tick(1);
  assert.equal(host.grants(), 3);
  assert.equal(
    host.order.filter((path) => path === sessionPaths.exchange).length,
    2,
  );

  await host.tick(240_000);
  assert.equal(host.grants(), 4);
  await host.showTab("hidden");
  await host.tick(1_000);
  assert.equal(host.grants(), 4);
  await host.showTab("visible");
  assert.equal(host.grants(), 5);
  let grants = 5;
  for (const delay of [2_000, 4_000, 8_000, 16_000, 32_000, 60_000, 60_000]) {
    await host.tick(delay - 1);
    assert.equal(host.grants(), grants);
    await host.tick(1);
    grants += 1;
    assert.equal(host.grants(), grants);
  }
  assert.equal(
    host.order.filter((path) => path === sessionPaths.exchange).length,
    3,
  );
  assert.ok(stage.shell() === shell);
});
