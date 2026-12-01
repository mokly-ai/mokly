import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { setImmediate } from "node:timers/promises";

import { accessWorkerPath } from "../dist/access/paths.js";
import { postMessageAdapter } from "../dist/index.js";

import {
  accessClock,
  accessFrame,
  deferred,
  frameOrigin,
  now,
  pageTransition,
  tokenPacket,
} from "./access_adapter_fixture.js";
import { probeHarness } from "./probe_wire_fixture.js";

test("renewal starts a minute before expiry and sends one token only to ready frames that asked", async (context) => {
  const clock = accessClock(context);
  const initial = { token: "initial", expiresAt: now + 120_000 };
  const update = { token: "next", expiresAt: now + 240_000 };
  const renewing = deferred<typeof update>();
  const access = context.mock.fn(async () => initial);
  access.mock.mockImplementationOnce(() => renewing.promise, 1);
  const adapter = postMessageAdapter({ frameOrigin, access });
  const first = accessFrame(adapter);
  await first.start();
  first.access("reload");
  first.load();
  const active = await first.ready();
  const direct = accessFrame(adapter);
  direct.load();
  const alsoActive = await direct.ready();
  const pending = accessFrame(adapter);
  const closed = assert.rejects(pending.mount, { code: "disposed" });
  clock.tick(59_999);
  assert.equal(access.mock.callCount(), 1);
  clock.tick(1);
  assert.equal(access.mock.callCount(), 2);
  const [v4Hello, v3Hello, v3Dispose] = direct.posts;
  const beforeRestore = direct.posts.length;
  direct.window.dispatchEvent(pageTransition("pagehide"));
  direct.window.dispatchEvent(pageTransition("pageshow"));
  assert.deepEqual(direct.posts.slice(beforeRestore), [
    v4Hello,
    v3Hello,
    v3Dispose,
  ]);
  await direct.ready();
  first.document.dispatchEvent(new Event("visibilitychange"));
  clock.tick(20_000);
  assert.equal(access.mock.callCount(), 2);
  const delivery = first.nextPost();
  renewing.resolve(update);
  assert.deepEqual(await delivery, tokenPacket(update.token, update.expiresAt));
  assert.deepEqual(direct.posts.slice(beforeRestore), [
    v4Hello,
    v3Hello,
    v3Dispose,
  ]);
  assert.deepEqual(pending.posts, []);
  active.dispose();
  first.assertListenersRemoved();
  clock.tick(500_000);
  assert.equal(access.mock.callCount(), 2);
  alsoActive.dispose();
  pending.abort();
  await closed;
});

test("a start page token does not start renewal until the replacement is ready", async (context) => {
  const clock = accessClock(context);
  const access = context.mock.fn(async () => ({
    token: "lease",
    expiresAt: Date.now() + 120_000,
  }));
  const frame = accessFrame(postMessageAdapter({ frameOrigin, access }));
  await frame.start(true);
  frame.access("reload");
  clock.tick(60_000);
  assert.equal(access.mock.callCount(), 1);
  frame.load();
  const mounted = await frame.ready();
  context.after(mounted.dispose);

  const renewed = frame.nextPost();
  clock.tick(0);
  assert.equal(access.mock.callCount(), 2);
  assert.deepEqual(access.mock.calls[1]?.arguments, [{ workerFailed: false }]);
  assert.deepEqual(await renewed, tokenPacket("lease", now + 180_000));
});

test("the answer to a ready frame sets the renewal expiry and the frame receives renewals", async (context) => {
  const clock = accessClock(context);
  const initial = { token: "initial", expiresAt: now + 180_000 };
  const relay = { token: "requested", expiresAt: now + 120_000 };
  const update = { token: "renewed", expiresAt: now + 240_000 };
  const access = context.mock.fn(async () => initial);
  access.mock.mockImplementationOnce(async () => relay, 1);
  access.mock.mockImplementationOnce(async () => update, 2);
  const adapter = postMessageAdapter({ frameOrigin, access });
  const first = accessFrame(adapter);
  await first.start();
  first.access("reload");
  first.load();
  const active = await first.ready();
  context.after(active.dispose);

  const direct = accessFrame(adapter);
  direct.load();
  const alsoActive = await direct.ready();
  context.after(alsoActive.dispose);
  const answer = direct.nextPost();
  direct.access("request", true);
  assert.equal(access.mock.callCount(), 2);
  assert.deepEqual(await answer, tokenPacket(relay.token, relay.expiresAt));
  const expected = tokenPacket(update.token, update.expiresAt);
  const renewed = Promise.all([first.nextPost(), direct.nextPost()]);
  clock.tick(59_999);
  assert.equal(access.mock.callCount(), 2);
  clock.tick(1);
  assert.equal(access.mock.callCount(), 3);
  assert.deepEqual(await renewed, [expected, expected]);
});

test("renewal observes the ten second interval after access phases and failures", async (context) => {
  const clock = accessClock(context);
  const initial = { token: "initial", expiresAt: now + 65_000 };
  const update = { token: "next", expiresAt: now + 240_000 };
  const access = context.mock.fn(async () => initial);
  access.mock.mockImplementationOnce(
    () => Promise.reject(new Error("Offline")),
    2,
  );
  access.mock.mockImplementationOnce(async () => update, 3);
  const adapter = postMessageAdapter({ frameOrigin, access });
  const first = accessFrame(adapter);
  await first.start();
  first.access("reload");
  first.load();
  const active = await first.ready();
  clock.tick(4_000);
  const other = accessFrame(adapter);
  await other.start();
  other.access("reload");
  other.load();
  const alsoActive = await other.ready();
  clock.tick(9_999);
  assert.equal(access.mock.callCount(), 2);
  clock.tick(1);
  await setImmediate();
  assert.equal(access.mock.callCount(), 3);
  const expected = [
    "hello",
    "hello",
    "dispose",
    "token",
    "hello",
    "hello",
    "dispose",
  ];
  assert.deepEqual(first.messageTypes(), expected);
  assert.deepEqual(other.messageTypes(), expected);
  clock.tick(9_999);
  assert.equal(access.mock.callCount(), 3);
  const delivery = first.nextPost();
  clock.tick(1);
  assert.deepEqual(await delivery, tokenPacket(update.token, update.expiresAt));
  assert.equal(access.mock.callCount(), 4);
  active.dispose();
  alsoActive.dispose();
});

test("visible pages and pageshow renew immediately and disposal removes their listeners", async (context) => {
  const clock = accessClock(context);
  const access = context.mock.fn(async () => ({
    token: "lease",
    expiresAt: Date.now() + 120_000,
  }));
  const frame = accessFrame(postMessageAdapter({ frameOrigin, access }));
  const removeWindowListener = context.mock.method(
    frame.window,
    "removeEventListener",
  );
  const removeDocumentListener = context.mock.method(
    frame.document,
    "removeEventListener",
  );
  await frame.start();
  frame.access("reload");
  const beforeLoad = frame.posts.length;
  frame.load();
  const [v4Hello, v3Hello, v3Dispose] = frame.posts.slice(beforeLoad);
  const probe = probeHarness(
    readFileSync(
      new URL("../dist/browser/frame-probe.js", import.meta.url),
      "utf8",
    ),
    new URL(frame.replacements[0]!).search,
  );
  const exchange = (data: string) => {
    const before = probe.messages.length;
    probe.send(data);
    assert.equal(probe.messages.length, before + 1);
    frame.raw(probe.messages[before]!.data);
  };
  exchange(v4Hello!.data);
  const mounted = await frame.mount;

  clock.setTime(now + 60_000);
  frame.document.visibilityState = "hidden";
  frame.document.dispatchEvent(new Event("visibilitychange"));
  assert.equal(access.mock.callCount(), 1);
  const visible = frame.nextPost();
  frame.document.visibilityState = "visible";
  frame.document.dispatchEvent(new Event("visibilitychange"));
  assert.equal(access.mock.callCount(), 2);
  assert.deepEqual(await visible, tokenPacket("lease", now + 180_000));

  const beforeRestore = frame.posts.length;
  frame.window.dispatchEvent(pageTransition("pagehide"));
  probe.listeners.get("pagehide")?.(pageTransition("pagehide"));
  clock.setTime(now + 120_000);
  probe.listeners.get("pageshow")?.(pageTransition("pageshow"));
  frame.window.dispatchEvent(pageTransition("pageshow"));
  const restored = frame.posts.slice(beforeRestore);
  assert.deepEqual(restored, [v4Hello, v3Hello, v3Dispose]);
  const shown = frame.nextPost();
  const [restoredV4Hello] = restored;
  exchange(restoredV4Hello!.data);
  assert.deepEqual(probe.messages[1], probe.messages[0]);
  assert.equal(access.mock.callCount(), 3);
  const renewed = await shown;
  assert.deepEqual(renewed, tokenPacket("lease", now + 240_000));
  probe.control(frameOrigin + accessWorkerPath);
  probe.send(renewed.data);
  assert.deepEqual(probe.workerMessages, [renewed.data]);

  clock.tick(5_000);
  const measurement = mounted.contentBox!();
  exchange(frame.posts.at(-1)!.data);
  assert.equal(await measurement, null);

  mounted.dispose();
  frame.assertListenersRemoved();
  assert.deepEqual(
    removeDocumentListener.mock.calls.map(({ arguments: [type] }) => type),
    ["visibilitychange"],
  );
  assert.ok(
    removeWindowListener.mock.calls.some(
      ({ arguments: [type] }) => type === "pageshow",
    ),
  );
  clock.tick(500_000);
  frame.document.dispatchEvent(new Event("visibilitychange"));
  frame.window.dispatchEvent(pageTransition("pagehide"));
  frame.window.dispatchEvent(pageTransition("pageshow"));
  assert.equal(access.mock.callCount(), 3);
});
