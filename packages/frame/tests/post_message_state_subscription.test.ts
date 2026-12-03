import assert from "node:assert/strict";
import test from "node:test";

import type { FrameEvent } from "../dist/frame_adapter.js";

import { stateFixture, watch } from "./post_message_state_fixture.js";

const names = [
  "hover",
  "click",
  "navigation",
  "pick-end",
  "geometry",
  "canvas-wheel",
  "canvas-pinch",
  "canvas-key",
  "canvas-focus",
  "canvas-blur",
  "canvas-press",
];

test("ready, listener changes, and canvasScroll share the latest subscription state", async (t) => {
  const received: FrameEvent[] = [];
  const listener = (event: FrameEvent) => received.push(event);
  const fake = await stateFixture(t, { onEvent: listener, canvasInput: true });
  assert.deepEqual(fake.bodies(), [
    { type: "subscribe", requestId: 1, events: names },
  ]);
  const scrolling = watch(fake.mounted.canvasScroll!(true));
  const offInitial = fake.mounted.subscribe(listener);
  offInitial();
  const offNext = fake.mounted.subscribe(listener);
  assert.equal(fake.requests().length, 1);
  await fake.barrier();
  assert.equal(scrolling.status(), "fulfilled");
  fake.ack(1);
  assert.deepEqual(fake.bodies().at(-1), {
    type: "subscribe",
    requestId: 3,
    events: [...names.slice(0, -1), "canvas-scroll", "canvas-press"],
  });
  fake.ack(3);
  offNext();
  assert.deepEqual(fake.bodies().at(-1), {
    type: "subscribe",
    requestId: 4,
    events: [],
  });
  await fake.mounted.canvasScroll!(false);
  const offFinal = fake.mounted.subscribe(listener);
  assert.equal(fake.requests().length, 4);
  fake.ack(4);
  assert.deepEqual(fake.bodies().at(-1), {
    type: "subscribe",
    requestId: 5,
    events: names,
  });
  fake.ack(5);
  fake.send({ type: "geometry" });
  assert.deepEqual(received, [{ type: "geometry" }]);
  fake.mounted.dispose();
  offFinal();
});
