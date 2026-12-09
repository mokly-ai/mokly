import assert from "node:assert/strict";
import test from "node:test";

import { instanceKey } from "../../../tests/helpers/fake_frame.js";
import type { FrameEvent } from "../dist/frame_adapter.js";

import {
  boundary,
  element,
  listFixture,
  otherKey,
  outcome,
  rangeUsage,
} from "./post_message_list_parts_fixture.js";

test("element list parts join in order while events keep arriving", async (t) => {
  const fake = await listFixture(t);
  const events: FrameEvent[] = [];
  fake.mounted.subscribe((event) => events.push(event));
  fake.send({ type: "ack", requestId: 1 });
  const result = outcome(fake.mounted.listElementBoundaries!([3, 1]));
  fake.send({
    type: "element-boundaries",
    requestId: 2,
    boundaries: [element(1, 1)],
    more: true,
  });
  assert.equal(fake.timers.size, 1);
  fake.send({ type: "geometry" });
  fake.send({
    type: "element-boundaries",
    requestId: 2,
    boundaries: [element(3)],
  });
  assert.deepEqual(await result, {
    status: "fulfilled",
    value: [
      { element: 1, boxes: [{ x: 0, y: 0, width: 0, height: 0 }] },
      { element: 3, boxes: [] },
    ],
  });
  assert.deepEqual(events, [{ type: "geometry" }]);
  assert.equal(fake.timers.size, 0);
});

test("instance list parts append continued ranges and then the next key", async (t) => {
  const fake = await listFixture(
    t,
    rangeUsage([instanceKey, instanceKey, otherKey]),
  );
  const result = outcome(fake.mounted.listInstanceBoundaries());
  fake.send({
    type: "boundaries",
    requestId: 1,
    boundaries: [boundary(instanceKey, [0])],
    more: true,
  });
  assert.equal(fake.timers.size, 1);
  fake.send({
    type: "boundaries",
    requestId: 1,
    boundaries: [boundary(instanceKey, [1]), boundary(otherKey, [2])],
  });
  assert.deepEqual(await result, {
    status: "fulfilled",
    value: [
      {
        key: instanceKey,
        ranges: [
          { id: "r-0", boxes: [] },
          { id: "r-1", boxes: [] },
        ],
      },
      { key: otherKey, ranges: [{ id: "r-2", boxes: [] }] },
    ],
  });
});

test("a list holds its request slot until the final part", async (t) => {
  const fake = await listFixture(t);
  const reads = Array.from({ length: 16 }, () =>
    outcome(fake.mounted.listInstanceBoundaries()),
  );
  fake.send({
    type: "boundaries",
    requestId: 1,
    boundaries: [boundary(instanceKey, [])],
    more: true,
  });
  assert.equal(fake.timers.size, 16);
  await assert.rejects(fake.mounted.listInstanceBoundaries(), {
    code: "limit",
  });
  fake.send({ type: "boundaries", requestId: 1, boundaries: [boundary()] });
  assert.deepEqual(await reads[0], {
    status: "fulfilled",
    value: [{ key: instanceKey, ranges: [{ id: "r-0", boxes: [] }] }],
  });
  const next = outcome(fake.mounted.listInstanceBoundaries());
  assert.equal(JSON.parse(fake.posts.at(-1)!.data).requestId, 17);
  fake.mounted.dispose();
  await Promise.all([...reads, next]);
});

test("the five-second reply timer runs from the request to its final part", async (t) => {
  const fake = await listFixture(t);
  const result = outcome(fake.mounted.listElementBoundaries!([0, 1]));
  fake.advance(4999);
  fake.send({
    type: "element-boundaries",
    requestId: 1,
    boundaries: [element(0)],
    more: true,
  });
  assert.equal(fake.timers.size, 1);
  fake.advance(1);
  assert.equal(fake.timers.size, 0);
  assert.deepEqual(await result, { status: "rejected", code: "timeout" });
});

test("a final part before the deadline clears the reply timer", async (t) => {
  const fake = await listFixture(t);
  const result = outcome(fake.mounted.listElementBoundaries!([0, 1]));
  fake.send({
    type: "element-boundaries",
    requestId: 1,
    boundaries: [element(0)],
    more: true,
  });
  assert.equal(fake.timers.size, 1);
  fake.advance(4999);
  fake.send({
    type: "element-boundaries",
    requestId: 1,
    boundaries: [element(1)],
  });
  assert.equal(fake.timers.size, 0);
  fake.advance(1);
  assert.deepEqual(await result, {
    status: "fulfilled",
    value: [element(0), element(1)],
  });
});

test("an error reply ends a partial list with the probe's error code", async (t) => {
  const fake = await listFixture(t);
  const result = outcome(fake.mounted.listElementBoundaries!([0, 1]));
  fake.send({
    type: "element-boundaries",
    requestId: 1,
    boundaries: [element(0)],
    more: true,
  });
  assert.equal(fake.timers.size, 1);
  fake.send({ type: "error", requestId: 1, code: "limit" });
  assert.deepEqual(await result, { status: "rejected", code: "limit" });
  assert.equal(fake.timers.size, 0);
});

for (const version of [4, 5] as const) {
  test(`version ${version} rejects list parts and preserves the earlier limit reply`, async (t) => {
    const fake = await listFixture(t, undefined, version);
    const parts = outcome(fake.mounted.listInstanceBoundaries());
    fake.send({
      type: "boundaries",
      requestId: 1,
      boundaries: [boundary()],
      more: true,
    });
    assert.equal(fake.timers.size, 0);
    assert.deepEqual(await parts, {
      status: "rejected",
      code: "invalid-message",
    });
    const limited = outcome(fake.mounted.listInstanceBoundaries());
    fake.send({ type: "error", requestId: 2, code: "limit" });
    assert.deepEqual(await limited, { status: "rejected", code: "limit" });
  });
}

test("disposing a mount rejects its partial list and clears the reply timer", async (t) => {
  const fake = await listFixture(t);
  const result = outcome(fake.mounted.listInstanceBoundaries());
  fake.send({
    type: "boundaries",
    requestId: 1,
    boundaries: [boundary(instanceKey, [])],
    more: true,
  });
  assert.equal(fake.timers.size, 1);
  fake.mounted.dispose();
  assert.deepEqual(await result, { status: "rejected", code: "disposed" });
  assert.equal(fake.timers.size, 0);
});

test("instance list parts still check the complete usage range order", async (t) => {
  const fake = await listFixture(
    t,
    rangeUsage([instanceKey, instanceKey, instanceKey]),
  );
  const result = outcome(fake.mounted.listInstanceBoundaries());
  fake.send({
    type: "boundaries",
    requestId: 1,
    boundaries: [boundary(instanceKey, [0, 2])],
    more: true,
  });
  assert.equal(fake.timers.size, 1);
  fake.send({
    type: "boundaries",
    requestId: 1,
    boundaries: [boundary(instanceKey, [1])],
  });
  assert.deepEqual(await result, {
    status: "rejected",
    code: "invalid-message",
  });
});

test("interleaved list replies keep each request's parts separate", async (t) => {
  const fake = await listFixture(t);
  const instances = outcome(fake.mounted.listInstanceBoundaries());
  const elements = outcome(fake.mounted.listElementBoundaries!([0, 1]));
  fake.send({
    type: "boundaries",
    requestId: 1,
    boundaries: [boundary(instanceKey, [])],
    more: true,
  });
  assert.equal(fake.timers.size, 2);
  fake.send({
    type: "element-boundaries",
    requestId: 2,
    boundaries: [element(0)],
    more: true,
  });
  fake.send({ type: "boundaries", requestId: 1, boundaries: [boundary()] });
  assert.deepEqual(await instances, {
    status: "fulfilled",
    value: [{ key: instanceKey, ranges: [{ id: "r-0", boxes: [] }] }],
  });
  assert.equal(fake.timers.size, 1);
  fake.send({
    type: "element-boundaries",
    requestId: 2,
    boundaries: [element(1)],
  });
  assert.deepEqual(await elements, {
    status: "fulfilled",
    value: [element(0), element(1)],
  });
});
