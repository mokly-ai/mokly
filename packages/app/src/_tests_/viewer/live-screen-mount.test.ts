import "../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent } from "@testing-library/react";

import { liveSession, sessionPaths } from "./live-session-fixture";

const { exchange, index, detail, descriptor, events } = sessionPaths;

test("the live viewer reads its index, detail, descriptor and stream with the session cookie", async (t) => {
  const host = liveSession(t);
  const stage = await host.mount();

  assert.deepEqual(
    host.requests
      .filter(({ path }) => path === index)
      .map(({ method, credentials }) => [method, credentials]),
    [
      ["HEAD", "include"],
      ["GET", "include"],
      ["GET", "include"],
    ],
  );
  for (const path of [detail, descriptor, events]) {
    assert.deepEqual(
      host.requests
        .filter((request) => request.path === path)
        .map(({ credentials }) => credentials),
      ["include"],
      path,
    );
  }
  assert.ok(stage.shell());
  assert.equal(host.grants(), 1);
});

test("the live viewer mounts only after the exchange confirmation returns", async (t) => {
  const confirmation = Promise.withResolvers<void>();
  t.after(() => confirmation.resolve());
  const host = liveSession(t, { confirmation: confirmation.promise });
  const stage = await host.mount();

  assert.deepEqual(host.order, ["grant", exchange, index]);
  assert.ok(stage.viewer() === null, "The viewer waits for confirmation");
  assert.equal(stage.shown(), undefined);

  await act(async () => confirmation.resolve());
  assert.ok(stage.shell());
  assert.deepEqual(stage.shown(), { kind: "live" });
  assert.deepEqual(host.order.slice(0, 4), ["grant", exchange, index, index]);
});

test("the live cookie renews every four minutes only while the stage shows live screens", async (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout", "setInterval"] });
  const host = liveSession(t);
  const stage = await host.mount(true);

  await host.tick(240_000);
  await host.showTab("hidden");
  await host.showTab("visible");
  assert.equal(host.grants(), 1);
  assert.ok(stage.viewer() === null);

  await stage.show();
  assert.ok(stage.viewer());
  assert.equal(host.grants(), 2);
  await host.tick(239_999);
  assert.equal(host.grants(), 2);
  await host.tick(1);
  assert.equal(host.grants(), 3);
  assert.equal(host.order.filter((path) => path === exchange).length, 3);

  await stage.leave();
  assert.ok(stage.viewer() === null);
  await host.tick(240_000);
  await host.showTab("hidden");
  await host.showTab("visible");
  assert.equal(host.grants(), 3);
});

test("a failed live confirmation names live screens and offers Try again", async (t) => {
  const host = liveSession(t, { confirmStatus: 503 });
  const stage = await host.mount();
  assert.ok(stage.viewer() === null);
  stage.getByText("Live screens couldn’t open");
  assert.equal(stage.shown(), undefined);
  stage.getByRole("button", { name: "Try again" });
});

test("a persistent live detail failure keeps the viewer and its Try again in place", async (t) => {
  const host = liveSession(t, { detailStatus: 503 });
  const stage = await host.mount();

  assert.equal(host.grants(), 1);
  const shell = stage.shell();
  assert.ok(shell);
  // The stage's preview state and the Browse tab's head each offer Try again.
  const retries = stage.getAllByRole("button", { name: "Try again" });
  assert.equal(retries.length, 2);
  const retry = retries[0]!;
  assert.equal(host.order.filter((path) => path === detail).length, 1);
  await act(async () => fireEvent.click(retry));
  assert.equal(host.order.filter((path) => path === detail).length, 2);
  assert.equal(host.order.filter((path) => path === events).length, 1);
  assert.equal(host.grants(), 1);
  assert.ok(stage.shell() === shell, "The same viewer shell remains mounted");
  assert.equal(stage.getAllByRole("button", { name: "Try again" }).length, 2);
});

test("a live detail 401 renews the cookie and repeats the read once", async (t) => {
  const host = liveSession(t, { unauthorizedOnce: [detail] });
  const stage = await host.mount();

  assert.deepEqual(
    host.order.filter((path) => [detail, exchange, "grant"].includes(path)),
    ["grant", exchange, detail, "grant", exchange, detail],
  );
  assert.equal(host.order.filter((path) => path === index).length, 3);
  assert.ok(
    stage.container.querySelector("iframe"),
    "The viewer accepted the detail",
  );
});

test("overlapping live detail and descriptor 401s share one exchange", async (t) => {
  const renewal = Promise.withResolvers<void>();
  t.after(() => renewal.resolve());
  const host = liveSession(t, {
    renewal: renewal.promise,
    unauthorizedOnce: [detail, descriptor],
  });
  const stage = await host.mount();
  const reads = () =>
    host.order.filter((path) => path === detail || path === descriptor).sort();

  assert.deepEqual(reads(), [detail, descriptor]);
  assert.equal(host.grants(), 2);
  assert.equal(host.order.filter((path) => path === exchange).length, 2);
  await host.showTab("hidden");
  await host.showTab("visible");
  assert.equal(host.grants(), 2);

  await act(async () => renewal.resolve());
  assert.deepEqual(reads(), [detail, detail, descriptor, descriptor]);
  assert.equal(host.grants(), 2);
  assert.ok(
    stage.container.querySelector("iframe"),
    "The viewer accepted the detail",
  );
});
