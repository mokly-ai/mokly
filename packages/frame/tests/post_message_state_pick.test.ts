import assert from "node:assert/strict";
import test from "node:test";

import { stateFixture, watch } from "./post_message_state_fixture.js";

test("replacing a waiting pick start with an idle stop resolves both without a request", async (t) => {
  const fake = await stateFixture(t);
  fake.fill(16);
  const start = watch(fake.mounted.pickElements!(true));
  const stop = watch(fake.mounted.pickElements!(false));
  await assert.rejects(fake.mounted.contentBox!(), { code: "limit" });
  assert.deepEqual([start.status(), stop.status()], ["fulfilled", "fulfilled"]);
  assert.equal(fake.requests().length, 16);
});

test("a waiting pick stop sends nothing when Escape has already ended the pick", async (t) => {
  const fake = await stateFixture(t);
  const start = fake.mounted.pickElements!(true);
  fake.ack(1);
  await start;
  fake.fill(16);
  const stop = watch(fake.mounted.pickElements!(false));
  fake.send({ type: "pick-end", reason: "escape" });
  fake.read(2);
  assert.equal(fake.requests().length, 17);
  assert.deepEqual(await stop.result, {
    status: "fulfilled",
    value: undefined,
  });
  const next = watch(fake.mounted.contentBox!());
  assert.equal(fake.requests().at(-1)!.requestId, 18);
  fake.read(18);
  assert.deepEqual(await next.result, { status: "fulfilled", value: null });
});

test("a queued pick stop preserves the probe's error reply", async (t) => {
  const fake = await stateFixture(t);
  const start = fake.mounted.pickElements!(true);
  fake.ack(1);
  await start;
  fake.fill(16);
  const stop = watch(fake.mounted.pickElements!(false));
  fake.read(2);
  assert.deepEqual(fake.bodies().at(-1), {
    type: "pick-elements",
    active: false,
    requestId: 18,
  });
  fake.send({ type: "error", requestId: 18, code: "invalid-boundary" });
  assert.deepEqual(await stop.result, {
    status: "rejected",
    code: "invalid-boundary",
  });
});
