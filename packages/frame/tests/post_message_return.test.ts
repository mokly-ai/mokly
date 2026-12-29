import assert from "node:assert/strict";
import test from "node:test";

import {
  fakeFrame,
  frameView,
  instanceKey,
} from "../../../tests/helpers/fake_frame.js";
import { postMessageAdapter } from "../dist/adapters/post_message_adapter.js";
import type { FrameErrorCode, FrameEvent } from "../dist/frame_adapter.js";
import { watchSameOriginRemount } from "../dist/internal.js";

import { mounted } from "./post_message_fixture.js";

type Mounted = Awaited<ReturnType<typeof mounted>>;

/** The messages that the mount sent after the first `from` messages. */
function sent(fixture: Pick<Mounted, "posts">, from = 0) {
  return fixture.posts
    .slice(from)
    .map(({ data }) => JSON.parse(data) as { type: string; requestId: number });
}

/** What the watch of the shell hears of the mount. */
function watch(fixture: Mounted) {
  const heard: (FrameErrorCode | "remount")[] = [];
  watchSameOriginRemount(
    fixture.frame,
    frameView.url,
    new AbortController().signal,
    (code) => heard.push(code),
    () => heard.push("remount"),
  );
  return heard;
}

/** The outcome of a call, which a test reads before the call settles. */
function outcome(call: Promise<unknown>) {
  const state = { value: "pending" };
  call.then(
    () => (state.value = "resolved"),
    (error: { code?: string }) => (state.value = String(error.code)),
  );
  return state;
}

const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

test("a mount greets its frame at each return and keeps its session after the answer", async () => {
  const fixture = await mounted();
  const heard = watch(fixture);
  for (let round = 0; round < 2; round++) {
    const from = fixture.posts.length;
    fixture.leave();
    assert.deepEqual(sent(fixture, from), [], "while the page leaves");
    fixture.back();
    assert.deepEqual(
      sent(fixture, from).map(({ type }) => type),
      ["hello"],
    );
    assert.equal(fixture.nonce(), fixture.sessionNonce);
    fixture.send({ type: "ready" }, fixture.sessionNonce);
    fixture.advance(5000);
  }
  assert.deepEqual(heard, []);
  const from = fixture.posts.length;
  const scrolled = fixture.mounted.scrollTo(instanceKey);
  const [request] = sent(fixture, from);
  fixture.send(
    { type: "ack", requestId: request!.requestId },
    fixture.sessionNonce,
  );
  await scrolled;
});

test("a frame that does not answer after the return gets a new mount and no error", async () => {
  const fixture = await mounted();
  const heard = watch(fixture);
  const events: FrameEvent[] = [];
  fixture.mounted.subscribe((event) => events.push(event));
  const [subscribe] = sent(fixture).slice(-1);
  fixture.send(
    { type: "ack", requestId: subscribe!.requestId },
    fixture.sessionNonce,
  );
  fixture.leave();
  fixture.back();
  fixture.advance(4999);
  assert.deepEqual(heard, []);
  fixture.advance(1);
  assert.deepEqual(heard, ["disposed"]);
  assert.equal(fixture.replacements.at(-1), "about:blank");
  fixture.load();
  assert.deepEqual(heard, ["disposed", "remount"]);
  assert.deepEqual(events, []);
  await assert.rejects(fixture.mounted.scrollTo(instanceKey), {
    code: "disposed",
  });
});

test("a request whose message was lost at the leave gives the frame a new mount", async () => {
  const fixture = await mounted();
  const heard = watch(fixture);
  const lost = outcome(fixture.mounted.scrollTo(instanceKey));
  fixture.leave();
  fixture.back();
  fixture.send({ type: "ready" }, fixture.sessionNonce);
  await settle();
  fixture.load();
  assert.equal(lost.value, "disposed");
  assert.deepEqual(heard, ["disposed", "remount"]);
});

test("a request from before the leave that gets its reply keeps the mount", async () => {
  const fixture = await mounted();
  const heard = watch(fixture);
  const from = fixture.posts.length;
  const waiting = fixture.mounted.scrollTo(instanceKey);
  const [request] = sent(fixture, from);
  fixture.leave();
  fixture.back();
  const later = outcome(fixture.mounted.scrollTo(instanceKey));
  fixture.send(
    { type: "ack", requestId: request!.requestId },
    fixture.sessionNonce,
  );
  fixture.send({ type: "ready" }, fixture.sessionNonce);
  await waiting;
  assert.equal(later.value, "pending", "a request after the return may wait");
  assert.deepEqual(heard, []);
});

test("a request that times out before the answer gives a new mount, and after it a failure", async () => {
  const away = await mounted();
  const heardAway = watch(away);
  const first = outcome(away.mounted.scrollTo(instanceKey));
  away.advance(4999);
  away.leave();
  away.back();
  away.advance(1);
  await settle();
  away.load();
  assert.equal(first.value, "timeout");
  assert.deepEqual(heardAway, ["disposed", "remount"]);

  const answered = await mounted();
  const heardAnswered = watch(answered);
  answered.leave();
  answered.back();
  answered.send({ type: "ready" }, answered.sessionNonce);
  const second = outcome(answered.mounted.scrollTo(instanceKey));
  answered.advance(5000);
  await settle();
  assert.equal(second.value, "timeout");
  assert.deepEqual(heardAnswered, ["timeout"]);
});

test("a mount whose frame had loaded greets it again at the return", async () => {
  const fake = fakeFrame();
  const mount = postMessageAdapter({
    frameOrigin: "https://frames.test",
  }).mount(fake.frame, frameView);
  fake.load();
  const nonce = fake.nonce();
  fake.advance(4000);
  fake.leave();
  const from = fake.posts.length;
  fake.back();
  assert.equal(sent(fake, from)[0]!.type, "hello");
  assert.equal(fake.nonce(), nonce);
  fake.advance(4000);
  fake.send({ type: "ready" }, nonce);
  (await mount).dispose();
  assert.deepEqual([...fake.timers], []);
});

test("a request that times out after the first answer of a returned mount fails it", async () => {
  const fake = fakeFrame();
  const mount = postMessageAdapter({
    frameOrigin: "https://frames.test",
  }).mount(fake.frame, frameView);
  fake.load();
  const nonce = fake.nonce();
  fake.leave();
  fake.back();
  fake.send({ type: "ready" }, nonce);
  const fixture = { ...fake, mounted: await mount, sessionNonce: nonce };
  const heard = watch(fixture);
  const late = outcome(fixture.mounted.scrollTo(instanceKey));
  fake.advance(5000);
  await settle();
  assert.equal(late.value, "timeout");
  assert.deepEqual(heard, ["timeout"]);
});

test("a mount whose load the browser stopped navigates its frame again at the return", async () => {
  const fake = fakeFrame();
  const mount = postMessageAdapter({
    frameOrigin: "https://frames.test",
  }).mount(fake.frame, frameView);
  const [address] = fake.replacements;
  fake.leave();
  assert.equal(fake.replacements.length, 1);
  fake.back();
  assert.deepEqual(fake.replacements, [address, address]);
  assert.deepEqual(fake.posts, []);
  fake.load();
  fake.send({ type: "ready" }, fake.nonce());
  (await mount).dispose();
});

test("a host page that the browser drops ends its mount", async () => {
  const fixture = await mounted();
  fixture.leave(false);
  assert.deepEqual(
    sent(fixture)
      .slice(-1)
      .map(({ type }) => type),
    ["dispose"],
  );
  await assert.rejects(fixture.mounted.scrollTo(instanceKey), {
    code: "disposed",
  });
});
