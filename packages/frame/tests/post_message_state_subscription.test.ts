import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate } from "node:timers/promises";

import { frameView } from "../../../tests/helpers/fake_frame.js";
import type { FrameEvent, MountedFrame } from "../dist/frame_adapter.js";

import { stateFixture, watch } from "./post_message_state_fixture.js";

const names = [
  "hover",
  "click",
  "navigation",
  "external-link",
  "pick-end",
  "geometry",
  "layers",
  "canvas-wheel",
  "canvas-pinch",
  "canvas-key",
  "canvas-focus",
  "canvas-blur",
  "canvas-press",
  "canvas-pointer",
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
    events: [
      ...names.slice(0, -2),
      "canvas-scroll",
      "canvas-press",
      "canvas-pointer",
    ],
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

test("replacing a waiting usage update call keeps the stop, highlight, and subscription in order", async (t) => {
  const cases: readonly {
    name: string;
    replace(frame: MountedFrame): Promise<void>;
    replacementId: number;
    events: string[];
  }[] = [
    {
      name: "stop",
      replace: (frame) => frame.pickElements!(false),
      replacementId: 3,
      events: names,
    },
    {
      name: "highlight",
      replace: (frame) => frame.highlight([], "off"),
      replacementId: 4,
      events: names,
    },
    {
      name: "subscription",
      replace: (frame) => frame.canvasScroll!(true),
      replacementId: 5,
      events: [
        ...names.slice(0, -2),
        "canvas-scroll",
        "canvas-press",
        "canvas-pointer",
      ],
    },
  ];
  for (const { name, replace, replacementId, events } of cases) {
    const fake = await stateFixture(t, {
      onEvent: () => {},
      canvasInput: true,
    });
    fake.ack(1);
    const start = watch(fake.mounted.pickElements!(true));
    const update = watch(fake.mounted.updateUsage!(frameView.usage));
    const replacement = watch(replace(fake.mounted));
    const statuses = () => [
      start.status(),
      update.status(),
      replacement.status(),
    ];

    assert.deepEqual(
      fake.bodies().slice(1),
      [{ type: "pick-elements", active: true, requestId: 2 }],
      name,
    );
    await setImmediate();
    assert.deepEqual(statuses(), ["pending", "pending", "pending"], name);
    fake.ack(2);
    assert.deepEqual(
      fake.bodies().slice(2),
      [
        { type: "pick-elements", active: false, requestId: 3 },
        { type: "highlight", keys: [], mode: "off", requestId: 4 },
        { type: "subscribe", events, requestId: 5 },
      ],
      name,
    );

    for (const id of [3, 4, 5]) if (id !== replacementId) fake.ack(id);
    await setImmediate();
    assert.deepEqual(statuses(), ["fulfilled", "fulfilled", "pending"], name);
    fake.ack(replacementId);
    await setImmediate();
    assert.deepEqual(statuses(), ["fulfilled", "fulfilled", "fulfilled"], name);
  }
});

test("overlapping usage updates send the later stop before the replaced highlight and subscription", async (t) => {
  const fake = await stateFixture(t);
  const frame = fake.mounted;
  const highlight = watch(frame.highlight([], "off"));
  const firstPick = watch(frame.pickElements!(true));
  fake.ack(2);

  const firstUpdate = watch(frame.updateUsage!(frameView.usage));
  assert.deepEqual(fake.bodies().slice(2), [
    { type: "pick-elements", active: false, requestId: 3 },
  ]);
  fake.ack(3);

  const secondPick = watch(frame.pickElements!(true));
  const secondUpdate = watch(frame.updateUsage!(frameView.usage));
  assert.deepEqual(fake.bodies().slice(3), [
    { type: "pick-elements", active: true, requestId: 4 },
  ]);
  const statuses = () =>
    [highlight, firstPick, firstUpdate, secondPick, secondUpdate].map((call) =>
      call.status(),
    );
  await setImmediate();
  assert.deepEqual(statuses(), [
    "pending",
    "fulfilled",
    "fulfilled",
    "pending",
    "pending",
  ]);

  fake.ack(1);
  assert.deepEqual(fake.bodies().slice(4), []);
  fake.ack(4);
  assert.deepEqual(fake.bodies().slice(4), [
    { type: "pick-elements", active: false, requestId: 5 },
    { type: "highlight", keys: [], mode: "off", requestId: 6 },
    { type: "subscribe", events: [], requestId: 7 },
  ]);

  fake.ack(6);
  fake.ack(7);
  await setImmediate();
  assert.deepEqual(statuses(), [
    "fulfilled",
    "fulfilled",
    "fulfilled",
    "fulfilled",
    "pending",
  ]);
  fake.ack(5);
  await setImmediate();
  assert.deepEqual(statuses(), [
    "fulfilled",
    "fulfilled",
    "fulfilled",
    "fulfilled",
    "fulfilled",
  ]);
});
