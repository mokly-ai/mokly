import assert from "node:assert/strict";
import test from "node:test";

import { fakeFrame, frameView } from "../../../tests/helpers/fake_frame.js";
import { postMessageAdapter } from "../dist/adapters/post_message_adapter.js";
import type { FrameEvent } from "../dist/frame_adapter.js";

import { envelopeText } from "./probe_envelope.js";

const adapter = postMessageAdapter({ frameOrigin: frameView.url.origin });
const host = "https://app.test";

test("only a live opening gives the frame forms permission and the mount keeps that opening", async (t) => {
  for (const live of [true, false]) {
    const fake = fakeFrame(host);
    const opening = adapter.opening!(frameView.url, host, { live })!;
    const sandbox = live
      ? "allow-same-origin allow-scripts allow-forms"
      : "allow-same-origin allow-scripts";
    assert.equal(opening.sandbox, sandbox);
    fake.attributes.set("sandbox", opening.sandbox);
    fake.attributes.set("src", opening.src);
    const mounting = adapter.mount(fake.frame, frameView);
    assert.deepEqual(fake.replacements, []);
    fake.load();
    fake.send({ type: "ready" }, fake.nonce());
    const mounted = await mounting;
    t.after(mounted.dispose);
    assert.equal(fake.attributes.get("sandbox"), sandbox);
  }
  assert.equal(
    adapter.opening!(frameView.url, host)!.sandbox,
    "allow-same-origin allow-scripts",
  );
});

async function mount(version: 11 | 10 | 9 | 8 = 11) {
  const fake = fakeFrame(host);
  const events: FrameEvent[] = [];
  const mounting = adapter.mount(fake.frame, {
    ...frameView,
    onEvent: (event) => events.push(event),
  });
  fake.load();
  const nonce = fake.nonce();
  const send = (body: object) => fake.raw(envelopeText(nonce, body, version));
  send({ type: "ready" });
  send({ type: "ack", requestId: 1 });
  return { ...fake, send, events, mounted: await mounting };
}

test("a live start resolves at the ack and delivers only valid outcomes in order", async (t) => {
  const frame = await mount();
  t.after(frame.mounted.dispose);
  assert.equal(typeof frame.mounted.startLive, "function");
  const ready = { type: "live-state", state: "ready" };
  const failed = { type: "live-state", state: "failed" };
  frame.send(ready);
  const started = frame.mounted.startLive!();
  frame.send({ ...ready, requestId: 2 });
  frame.send(ready);
  assert.deepEqual(frame.events, []);
  await assert.rejects(frame.mounted.startLive!(), { code: "unavailable" });
  assert.deepEqual(JSON.parse(frame.posts.at(-1)!.data), {
    channel: "mokly-frame-probe",
    version: 11,
    nonce: frame.nonce(),
    type: "live-start",
    requestId: 2,
  });
  frame.send({ type: "ack", requestId: 2 });
  await started;
  assert.deepEqual(frame.events, []);
  frame.send({ type: "live-state" });
  frame.send({ ...ready, extra: true });
  frame.send({ ...ready, state: "other" });
  assert.deepEqual(frame.events, []);
  frame.send(ready);
  frame.send(ready);
  frame.advance(15_000);
  assert.deepEqual(frame.events, [{ type: "live", state: "ready" }]);
  frame.send(failed);
  frame.send(ready);
  frame.send(failed);
  assert.deepEqual(frame.events, [
    { type: "live", state: "ready" },
    { type: "live", state: "failed" },
  ]);
});

test("a refused live start rejects without a live event or a second request", async (t) => {
  const frame = await mount();
  t.after(frame.mounted.dispose);
  assert.equal(typeof frame.mounted.startLive, "function");
  const started = frame.mounted.startLive!();
  frame.send({ type: "error", code: "unavailable", requestId: 2 });
  await assert.rejects(started, { code: "unavailable" });
  await assert.rejects(frame.mounted.startLive!(), { code: "unavailable" });
  frame.send({ type: "live-state", state: "failed" });
  assert.deepEqual(frame.events, []);
  assert.equal(
    frame.posts.filter(({ data }) => JSON.parse(data).type === "live-start")
      .length,
    1,
  );
  assert.equal(frame.timers.size, 0);
});

test("the start limit runs from the ack and ends the mount", async (t) => {
  const frame = await mount();
  t.after(frame.mounted.dispose);
  assert.equal(typeof frame.mounted.startLive, "function");
  const started = frame.mounted.startLive!();
  frame.advance(4_000);
  frame.send({ type: "ack", requestId: 2 });
  await started;
  frame.advance(14_999);
  assert.deepEqual(frame.events, []);
  frame.advance(1);
  frame.send({ type: "live-state", state: "ready" });
  assert.deepEqual(frame.events, [{ type: "live", state: "failed" }]);
  assert.equal(JSON.parse(frame.posts.at(-1)!.data).type, "dispose");
  await assert.rejects(frame.mounted.contentBox!(), { code: "disposed" });
  assert.equal(frame.timers.size, 0);
});

test("disposing a start that awaits an outcome cancels the live limit", async () => {
  const frame = await mount();
  assert.equal(typeof frame.mounted.startLive, "function");
  const started = frame.mounted.startLive!();
  frame.send({ type: "ack", requestId: 2 });
  await started;
  frame.mounted.dispose();
  assert.equal(frame.timers.size, 0);
  frame.advance(15_000);
  assert.deepEqual(frame.events, []);
});

for (const version of [10, 9, 8] as const)
  test(`a version ${version} publication stays static and keeps its content box`, async (t) => {
    const frame = await mount(version);
    t.after(frame.mounted.dispose);
    assert.equal(typeof frame.mounted.startLive, "function");
    const sent = frame.posts.length;
    await assert.rejects(frame.mounted.startLive!(), { code: "unavailable" });
    assert.equal(frame.posts.length, sent);
    const box = frame.mounted.contentBox!();
    frame.send({ type: "content-box", requestId: 2, contentBox: null });
    assert.equal(await box, null);
  });
