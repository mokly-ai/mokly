import assert from "node:assert/strict";
import test from "node:test";

import type { FrameEvent } from "../dist/frame_adapter.js";

import { mounted } from "./post_message_fixture.js";

const scroll = {
  type: "canvas-scroll",
  deltaX: 4,
  deltaY: -30,
  deltaMode: 0,
} as const;

/** The event names of the last subscribe request. */
const subscribed = (posts: readonly { data: string }[]): string[] =>
  (JSON.parse(posts.at(-1)!.data) as { events: string[] }).events;

test("canvasScroll adds the plain wheel to a canvas subscription and takes it out again", async (t) => {
  const fake = await mounted({ status: "unavailable" }, true, true);
  t.after(fake.mounted.dispose);
  const events: FrameEvent[] = [];
  fake.mounted.subscribe((event) => events.push(event));
  assert.equal(subscribed(fake.posts).includes("canvas-scroll"), true);
  fake.send({ type: "ack", requestId: 1 }, fake.sessionNonce);
  fake.send(scroll, fake.sessionNonce);
  assert.deepEqual(events.splice(0), [scroll]);

  const stopping = fake.mounted.canvasScroll!(false);
  assert.equal(subscribed(fake.posts).includes("canvas-scroll"), false);
  assert.equal(subscribed(fake.posts).includes("canvas-press"), true);
  fake.send({ type: "ack", requestId: 2 }, fake.sessionNonce);
  await stopping;
  fake.send(scroll, fake.sessionNonce);
  assert.deepEqual(events, []);

  const starting = fake.mounted.canvasScroll!(true);
  assert.equal(subscribed(fake.posts).includes("canvas-scroll"), true);
  fake.send({ type: "ack", requestId: 3 }, fake.sessionNonce);
  await starting;
});

test("a canvas mount keeps the page's scroll until canvasScroll asks for it", async (t) => {
  const fake = await mounted({ status: "unavailable" }, true);
  t.after(fake.mounted.dispose);
  fake.mounted.subscribe(() => {});
  assert.equal(subscribed(fake.posts).includes("canvas-scroll"), false);
});

test("scrollBy sends its distance without a request, so it waits for no reply", async (t) => {
  const fake = await mounted({ status: "unavailable" }, true);
  t.after(fake.mounted.dispose);
  await fake.mounted.scrollBy!(-40);
  assert.deepEqual(JSON.parse(fake.posts.at(-1)!.data), {
    channel: "mokly-frame-probe",
    version: 10,
    nonce: fake.sessionNonce,
    type: "scroll-by",
    deltaY: -40,
  });
});
