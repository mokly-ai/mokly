import assert from "node:assert/strict";
import test from "node:test";

import { instanceKey } from "../../../tests/helpers/fake_frame.js";

import {
  boundary,
  element,
  listFixture,
  otherKey,
  outcome,
  rangeUsage,
} from "./post_message_list_parts_fixture.js";

const cases = [
  {
    name: "duplicate element numbers",
    first: element(1),
    next: { boundaries: [element(1)] },
  },
  {
    name: "descending element numbers",
    first: element(1),
    next: { boundaries: [element(0)] },
  },
  { name: "an empty middle part", next: { boundaries: [], more: true } },
  { name: "an empty final part", requested: [0], next: { boundaries: [] } },
  { name: "more false", next: { boundaries: [element(1)], more: false } },
  { name: "more null", next: { boundaries: [element(1)], more: null } },
  { name: "more one", next: { boundaries: [element(1)], more: 1 } },
  { name: "more text", next: { boundaries: [element(1)], more: "true" } },
  { name: "an unknown field", next: { boundaries: [element(1)], extra: true } },
  {
    name: "a range-list reply for an element request",
    next: { type: "boundaries", boundaries: [boundary()] },
  },
  {
    name: "more than 64 boxes on an element",
    next: { boundaries: [element(1, 65)] },
  },
  {
    name: "a final number set different from the request",
    requested: [0, 2],
    next: { boundaries: [element(1)] },
  },
];

for (const scenario of cases) {
  test(`element list parts reject ${scenario.name}`, async (t) => {
    const fake = await listFixture(t);
    const result = outcome(
      fake.mounted.listElementBoundaries!(scenario.requested ?? [0, 1]),
    );
    fake.send({
      type: "element-boundaries",
      requestId: 1,
      boundaries: [scenario.first ?? element(0)],
      more: true,
    });
    assert.equal(fake.timers.size, 1);
    fake.send({ type: "element-boundaries", requestId: 1, ...scenario.next });
    assert.equal(fake.timers.size, 0);
    assert.deepEqual(await result, {
      status: "rejected",
      code: "invalid-message",
    });
  });
}

for (const scenario of [
  {
    name: "descending keys",
    first: boundary(otherKey),
    next: [boundary(instanceKey, [1])],
  },
  {
    name: "duplicate range ids across keys",
    first: boundary(instanceKey),
    next: [boundary(otherKey)],
  },
  {
    name: "duplicate range ids on a continued key",
    first: boundary(instanceKey),
    next: [boundary(instanceKey)],
  },
  {
    name: "a final range id outside the usage",
    first: boundary(instanceKey, []),
    next: [boundary(instanceKey, [1])],
  },
  {
    name: "a final key set different from the usage",
    first: boundary(instanceKey),
    next: [boundary(otherKey, [1])],
  },
  { name: "an empty final part", first: boundary(instanceKey), next: [] },
  {
    name: "an empty middle part",
    first: boundary(instanceKey),
    next: [],
    more: true,
  },
]) {
  test(`instance list parts reject ${scenario.name}`, async (t) => {
    const fake = await listFixture(t);
    const result = outcome(fake.mounted.listInstanceBoundaries());
    fake.send({
      type: "boundaries",
      requestId: 1,
      boundaries: [scenario.first],
      more: true,
    });
    assert.equal(fake.timers.size, 1);
    fake.send({
      type: "boundaries",
      requestId: 1,
      boundaries: scenario.next,
      ...(scenario.more ? { more: true } : {}),
    });
    assert.equal(fake.timers.size, 0);
    assert.deepEqual(await result, {
      status: "rejected",
      code: "invalid-message",
    });
  });
}

test("instance list parts reject a missing usage key after joining a continuation", async (t) => {
  const fake = await listFixture(t, rangeUsage([instanceKey, otherKey]));
  const result = outcome(fake.mounted.listInstanceBoundaries());
  fake.send({
    type: "boundaries",
    requestId: 1,
    boundaries: [boundary(instanceKey)],
    more: true,
  });
  assert.equal(fake.timers.size, 1);
  fake.send({
    type: "boundaries",
    requestId: 1,
    boundaries: [boundary(instanceKey, [])],
  });
  assert.deepEqual(await result, {
    status: "rejected",
    code: "invalid-message",
  });
});
