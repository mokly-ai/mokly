import assert from "node:assert/strict";
import test from "node:test";

import { instanceKey } from "../../../tests/helpers/fake_frame.js";

import { stateFixture, watch } from "./post_message_state_fixture.js";

test("a highlight burst resolves replaced calls and sends the newest state after either reply", async (t) => {
  for (const reply of ["ack", "error"] as const) {
    const fake = await stateFixture(t);
    const first = watch(fake.mounted.highlight([instanceKey], "pick"));
    const replaced = [
      watch(fake.mounted.highlight([], "off")),
      watch(fake.mounted.highlight([instanceKey], "highlight")),
    ];
    const newest = watch(fake.mounted.highlight([instanceKey], "pick"));
    assert.equal(fake.requests().length, 1, reply);
    await fake.barrier();
    assert.deepEqual(
      replaced.map((call) => call.status()),
      ["fulfilled", "fulfilled"],
      reply,
    );
    assert.equal(newest.status(), "pending", reply);
    fake.send(
      reply === "ack"
        ? { type: "ack", requestId: 1 }
        : { type: "error", requestId: 1, code: "unavailable" },
    );
    assert.deepEqual(
      fake.bodies().at(-1),
      { type: "highlight", requestId: 3, keys: [instanceKey], mode: "pick" },
      reply,
    );
    fake.ack(3);
    assert.deepEqual(
      await first.result,
      reply === "ack"
        ? { status: "fulfilled", value: undefined }
        : { status: "rejected", code: "unavailable" },
      reply,
    );
    assert.deepEqual(
      await newest.result,
      { status: "fulfilled", value: undefined },
      reply,
    );
    await Promise.all(replaced.map((call) => call.result));
  }
});

test("queued highlights keep call-time keys and invalid calls cannot replace them", async (t) => {
  const fake = await stateFixture(t);
  fake.fill(16);
  const keys = [instanceKey];
  const valid = watch(fake.mounted.highlight(keys, "highlight"));
  keys[0] = "f".repeat(64);
  await assert.rejects(fake.mounted.highlight(keys, "pick"), {
    code: "missing-instance",
  });
  assert.equal(valid.status(), "pending");
  fake.read(1);
  assert.deepEqual(fake.bodies().at(-1), {
    type: "highlight",
    requestId: 17,
    keys: [instanceKey],
    mode: "highlight",
  });
  fake.ack(17);
  assert.deepEqual(await valid.result, {
    status: "fulfilled",
    value: undefined,
  });
});

test("waiting state calls reject with the pending requests' disposal or timeout code", async (t) => {
  for (const code of ["disposed", "timeout"] as const) {
    const fake = await stateFixture(t);
    const reads = fake.fill(16);
    const waiting = watch(fake.mounted.highlight([], "off"));
    if (code === "disposed") fake.mounted.dispose();
    else fake.advance(5000);
    assert.deepEqual(await waiting.result, { status: "rejected", code }, code);
    assert.equal(
      fake.requests().filter(({ type }) => type === "highlight").length,
      0,
      code,
    );
    assert.equal(fake.timers.size, 0, code);
    assert.deepEqual(
      (await Promise.all(reads.map((call) => call.result))).map(
        (result) => result.status,
      ),
      Array.from({ length: 16 }, () => "rejected"),
      code,
    );
  }
});
