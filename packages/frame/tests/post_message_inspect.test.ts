import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate } from "node:timers/promises";

import { stateFixture, watch } from "./post_message_state_fixture.js";

test("Inspect sends the newest waiting state after its own reply without usage", async (t) => {
  const fake = await stateFixture(t, { usage: { status: "unavailable" } });
  const { inspect } = fake.mounted;
  assert.equal(typeof inspect, "function");

  const first = watch(inspect!(true));
  const replaced = watch(inspect!(true));
  const newest = watch(inspect!(false));
  fake.mounted.subscribe(() => {});
  const highlight = watch(fake.mounted.highlight([], "off"));
  assert.deepEqual(fake.bodies(), [
    { type: "inspect", requestId: 1, on: true },
    {
      type: "subscribe",
      requestId: 2,
      events: ["navigation", "external-link"],
    },
    { type: "highlight", requestId: 3, keys: [], mode: "off" },
  ]);
  await setImmediate();
  const statuses = () => [
    first.status(),
    replaced.status(),
    newest.status(),
    highlight.status(),
  ];
  assert.deepEqual(statuses(), ["pending", "fulfilled", "pending", "pending"]);

  fake.ack(2);
  fake.ack(3);
  assert.equal(fake.requests().length, 3);
  fake.ack(1);
  assert.deepEqual(fake.bodies().slice(3), [
    { type: "inspect", requestId: 4, on: false },
  ]);
  await setImmediate();
  assert.deepEqual(statuses(), [
    "fulfilled",
    "fulfilled",
    "pending",
    "fulfilled",
  ]);
  fake.ack(4);
  await setImmediate();
  assert.equal(newest.status(), "fulfilled");
});

test("waiting Inspect calls receive the disposal or timeout error", async (t) => {
  for (const code of ["disposed", "timeout"] as const) {
    const fake = await stateFixture(t);
    const first = watch(fake.mounted.inspect!(true));
    const waiting = watch(fake.mounted.inspect!(false));
    if (code === "disposed") fake.mounted.dispose();
    else fake.advance(5000);
    const later = watch(fake.mounted.inspect!(true));
    await setImmediate();
    assert.deepEqual(
      [first.status(), waiting.status(), later.status()],
      ["rejected", "rejected", "rejected"],
      code,
    );
    assert.deepEqual(await first.result, { status: "rejected", code });
    assert.deepEqual(await waiting.result, { status: "rejected", code });
    assert.deepEqual(await later.result, {
      status: "rejected",
      code: "disposed",
    });
    assert.deepEqual(
      fake.bodies(),
      [{ type: "inspect", requestId: 1, on: true }],
      code,
    );
  }
});
