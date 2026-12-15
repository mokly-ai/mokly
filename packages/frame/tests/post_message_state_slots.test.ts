import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate } from "node:timers/promises";

import { frameView, instanceKey } from "../../../tests/helpers/fake_frame.js";
import type { MountedFrame } from "../dist/frame_adapter.js";

import { stateFixture, watch } from "./post_message_state_fixture.js";

test("state changes take the first free slot before another read in a full window", async (t) => {
  const cases: readonly {
    name: string;
    change(frame: MountedFrame): Promise<void>;
    body: object;
  }[] = [
    {
      name: "highlight",
      change: (frame) => frame.highlight([instanceKey], "highlight"),
      body: { type: "highlight", keys: [instanceKey], mode: "highlight" },
    },
    {
      name: "viewer clear",
      change: (frame) => frame.highlight([], "off"),
      body: { type: "highlight", keys: [], mode: "off" },
    },
    {
      name: "element pick",
      change: (frame) => frame.pickElements!(true),
      body: { type: "pick-elements", active: true },
    },
  ];
  for (const { name, change, body } of cases) {
    const fake = await stateFixture(t);
    fake.fill(16);
    const state = watch(change(fake.mounted));
    await assert.rejects(fake.mounted.contentBox!(), { code: "limit" }, name);
    assert.equal(state.status(), "pending", name);
    fake.read(1);
    assert.deepEqual(fake.bodies().at(-1), { ...body, requestId: 17 }, name);
    await assert.rejects(fake.mounted.contentBox!(), { code: "limit" }, name);
    fake.ack(17);
    assert.deepEqual(
      await state.result,
      { status: "fulfilled", value: undefined },
      name,
    );
  }
});

test("waiting state kinds use call order and a replacement takes its newer position", async (t) => {
  const fake = await stateFixture(t);
  fake.fill(16);
  const replaced = watch(fake.mounted.highlight([], "off"));
  const off = fake.mounted.subscribe(() => {});
  const picking = watch(fake.mounted.pickElements!(true));
  const highlight = watch(fake.mounted.highlight([instanceKey], "highlight"));
  await assert.rejects(fake.mounted.contentBox!(), { code: "limit" });
  assert.equal(replaced.status(), "fulfilled");
  for (const [read, expected, id] of [
    [1, "subscribe", 17],
    [2, "pick-elements", 18],
    [3, "highlight", 19],
  ] as const) {
    fake.read(read);
    assert.deepEqual(
      fake
        .requests()
        .slice(16)
        .map(({ type }) => type),
      ["subscribe", "pick-elements", "highlight"].slice(0, read),
      expected,
    );
    assert.equal(fake.requests().at(-1)!.requestId, id, expected);
  }
  for (const id of [17, 18, 19]) fake.ack(id);
  assert.deepEqual(await picking.result, {
    status: "fulfilled",
    value: undefined,
  });
  assert.deepEqual(await highlight.result, {
    status: "fulfilled",
    value: undefined,
  });
  fake.mounted.dispose();
  off();
});

test("a replacement usage stop takes the first free slot ahead of Inspect", async (t) => {
  const fake = await stateFixture(t);
  const frame = fake.mounted;
  const picking = watch(frame.pickElements!(true));
  fake.ack(1);
  fake.fill(16);

  watch(frame.updateUsage!(frameView.usage));
  watch(frame.inspect!(true));
  const stop = watch(frame.pickElements!(false));
  assert.equal(fake.requests().length, 17);
  fake.read(2);
  assert.deepEqual(fake.bodies().slice(17), [
    { type: "pick-elements", active: false, requestId: 18 },
  ]);

  await setImmediate();
  assert.equal(picking.status(), "fulfilled");
  assert.equal(stop.status(), "pending");
  fake.ack(18);
  await setImmediate();
  assert.equal(stop.status(), "fulfilled");
});

test("usage updates stop a pick and settle their calls with 14, 15, or 16 pending reads", async (t) => {
  for (const count of [14, 15, 16]) {
    const label = `${count} pending reads`;
    const fake = await stateFixture(t);
    const picking = fake.mounted.pickElements!(true);
    fake.ack(1);
    await picking;
    const reads = fake.fill(count);
    const before = fake.requests().length;
    const update = watch(fake.mounted.updateUsage!(frameView.usage));
    for (let id = 2; id <= count + 1; id++) fake.read(id);
    await Promise.all(reads.map((call) => call.result));
    const changed = fake.bodies().slice(before);
    assert.deepEqual(
      changed,
      [
        { type: "pick-elements", active: false, requestId: count + 2 },
        { type: "highlight", keys: [], mode: "off", requestId: count + 3 },
        { type: "subscribe", events: [], requestId: count + 4 },
      ],
      label,
    );
    fake.ack(count + 2);
    fake.ack(count + 3);
    await fake.barrier();
    assert.equal(update.status(), "pending", label);
    fake.ack(count + 4);
    assert.deepEqual(
      await update.result,
      { status: "fulfilled", value: undefined },
      label,
    );
  }
});
