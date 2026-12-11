import assert from "node:assert/strict";
import test from "node:test";

import { frameView, instanceKey } from "../../../tests/helpers/fake_frame.js";
import { FrameError } from "../dist/adapters/frame_error.js";
import type { FrameEvent } from "../dist/frame_adapter.js";
import type { Message } from "../dist/probe/schema.js";

import { mounted } from "./post_message_fixture.js";

const check = { count: 4, tagChecksum: 1615485600 };
const box = { x: 10, y: 20, width: 160, height: 40 };
const boxModel = {
  box,
  border: { top: 2, right: 2, bottom: 2, left: 2 },
  padding: { top: 6, right: 12, bottom: 6, left: 12 },
};

test("version 7 mounts send every map converter element request and resolve its matching reply", async (t) => {
  const fake = await mounted();
  const frame = fake.mounted;
  t.after(frame.dispose);
  const before = fake.posts.length;
  assert.equal(typeof frame.checkElements, "function");
  assert.equal(typeof frame.listElementBoundaries, "function");
  assert.equal(typeof frame.elementBoxModel, "function");
  assert.equal(typeof frame.scrollToElement, "function");
  assert.equal(typeof frame.pickElements, "function");

  const checked = frame.checkElements!(check);
  fake.send({ type: "ack", requestId: 1 }, fake.sessionNonce);
  await checked;

  const elements = [3, 1];
  const listed = frame.listElementBoundaries!(elements);
  elements[0] = 2;
  const boundaries = [
    { element: 1, boxes: [box] },
    { element: 3, boxes: [] },
  ];
  fake.send(
    { type: "element-boundaries", requestId: 2, boundaries },
    fake.sessionNonce,
  );
  assert.deepEqual(await listed, boundaries);

  const measured = frame.elementBoxModel!(1);
  fake.send({ type: "box-model", requestId: 3, boxModel }, fake.sessionNonce);
  assert.deepEqual(await measured, boxModel);

  const scrolled = frame.scrollToElement!(1);
  fake.send({ type: "ack", requestId: 4 }, fake.sessionNonce);
  await scrolled;

  const picked = frame.pickElements!(true);
  fake.send({ type: "ack", requestId: 5 }, fake.sessionNonce);
  await picked;

  assert.deepEqual(
    fake.posts
      .slice(before)
      .map(({ data, origin }) => [JSON.parse(data), origin]),
    [
      { type: "check-elements", requestId: 1, ...check },
      { type: "list-elements", requestId: 2, elements: [3, 1] },
      { type: "measure-element", requestId: 3, element: 1 },
      { type: "scroll-to-element", requestId: 4, element: 1 },
      { type: "pick-elements", requestId: 5, active: true },
    ].map((body) => [
      {
        channel: "mokly-frame-probe",
        version: 7,
        nonce: fake.sessionNonce,
        ...body,
      },
      "https://frames.test",
    ]),
  );
});

test("element replies reject the wrong number set, preserve probe codes, and obey disposal", async (t) => {
  const fake = await mounted();
  const frame = fake.mounted;
  t.after(frame.dispose);
  assert.equal(typeof frame.listElementBoundaries, "function");

  const wrongNumbers = frame.listElementBoundaries!([1, 3]);
  fake.send(
    {
      type: "element-boundaries",
      requestId: 1,
      boundaries: [
        { element: 1, boxes: [] },
        { element: 2, boxes: [] },
      ],
    },
    fake.sessionNonce,
  );
  await assert.rejects(wrongNumbers, { code: "invalid-message" });

  const unchecked = frame.checkElements!(check);
  fake.send(
    { type: "error", requestId: 2, code: "invalid-boundary" },
    fake.sessionNonce,
  );
  await assert.rejects(unchecked, { code: "invalid-boundary" });

  const missing = frame.scrollToElement!(4);
  fake.send(
    { type: "error", requestId: 3, code: "missing-instance" },
    fake.sessionNonce,
  );
  await assert.rejects(missing, { code: "missing-instance" });

  const oversized = frame.listElementBoundaries!([1]);
  fake.send({ type: "error", requestId: 4, code: "limit" }, fake.sessionNonce);
  await assert.rejects(oversized, { code: "limit" });

  const obsolete = frame.elementBoxModel!(1);
  const pending = frame.pickElements!(true);
  const rejected = frame.scrollToElement!(4);
  fake.send(
    { type: "box-model", requestId: 5, boxModel: null },
    fake.sessionNonce,
  );
  fake.send(
    { type: "error", requestId: 7, code: "missing-instance" },
    fake.sessionNonce,
  );
  fake.load();
  await assert.rejects(obsolete, { code: "disposed" });
  await assert.rejects(pending, { code: "disposed" });
  await assert.rejects(rejected, { code: "disposed" });
  await assert.rejects(frame.checkElements!(check), { code: "disposed" });
  assert.equal(fake.timers.size, 0);
});

test("version 7 forwards element hover, null-key click, and hover exit", async (t) => {
  const fake = await mounted();
  t.after(fake.mounted.dispose);
  const events: FrameEvent[] = [];
  fake.mounted.subscribe((event) => events.push(event));
  fake.send({ type: "ack", requestId: 1 }, fake.sessionNonce);
  const hover = {
    type: "hover",
    key: instanceKey,
    boxes: [box],
    element: 0,
  } as const;
  const click = { type: "click", key: null, boxes: [], element: 3 } as const;
  const exit = { type: "hover", key: null, boxes: [] } as const;
  for (const event of [hover, click, exit]) fake.send(event, fake.sessionNonce);
  assert.deepEqual(events, [hover, click, exit]);
});

test("element requests require ready usage and time out through the mount transport", async (t) => {
  const pendingUsage = await mounted({ status: "unavailable" });
  t.after(pendingUsage.mounted.dispose);
  const before = pendingUsage.posts.length;
  assert.equal(typeof pendingUsage.mounted.checkElements, "function");
  await assert.rejects(pendingUsage.mounted.checkElements!(check), {
    code: "unavailable",
  });
  assert.equal(pendingUsage.posts.length, before);

  const fake = await mounted();
  t.after(fake.mounted.dispose);
  const request = fake.mounted.checkElements!(check);
  fake.expire();
  await assert.rejects(request, { code: "timeout" });
  await assert.rejects(fake.mounted.checkElements!(check), {
    code: "disposed",
  });
  assert.equal(fake.timers.size, 0);
});

test("an element stop reaches the frame and still reports unavailable usage", async (t) => {
  const fake = await mounted();
  t.after(fake.mounted.dispose);
  const picked = fake.mounted.pickElements!(true);
  fake.send({ type: "ack", requestId: 1 }, fake.sessionNonce);
  await picked;

  const post = t.mock.method(fake.frame.contentWindow!, "postMessage", () => {
    throw new FrameError("unavailable");
  });
  await assert.rejects(fake.mounted.updateUsage!({ status: "unavailable" }), {
    code: "unavailable",
  });
  post.mock.restore();
  const before = fake.posts.length;

  const stopped = assert.rejects(fake.mounted.pickElements!(false), {
    code: "unavailable",
  });
  fake.send(
    { type: "error", requestId: 5, code: "invalid-boundary" },
    fake.sessionNonce,
  );
  await stopped;

  await assert.rejects(fake.mounted.pickElements!(true), {
    code: "unavailable",
  });
  assert.deepEqual(
    fake.posts.slice(before).map(({ data }) => JSON.parse(data)),
    [
      {
        channel: "mokly-frame-probe",
        version: 7,
        nonce: fake.sessionNonce,
        type: "pick-elements",
        requestId: 5,
        active: false,
      },
    ],
  );
});

test("a ready-to-ready usage update stops a pending element pick and accepts the stop's error reply", async (t) => {
  const fake = await mounted();
  t.after(fake.mounted.dispose);
  const picking = fake.mounted.pickElements!(true);
  const before = fake.posts.length;
  const updated = fake.mounted.updateUsage!(frameView.usage);
  const completed = Promise.allSettled([picking, updated]);
  assert.equal(fake.posts.length, before);
  fake.send({ type: "ack", requestId: 1 }, fake.sessionNonce);
  const messages = fake.posts
    .slice(before)
    .map(({ data }) => JSON.parse(data) as Message);
  for (const message of messages) {
    if (!("requestId" in message) || message.requestId === null) continue;
    const { requestId } = message;
    fake.send(
      message.type === "pick-elements"
        ? { type: "error", requestId, code: "invalid-boundary" }
        : { type: "ack", requestId },
      fake.sessionNonce,
    );
  }
  assert.deepEqual(await completed, [
    { status: "fulfilled", value: undefined },
    { status: "fulfilled", value: undefined },
  ]);

  assert.deepEqual(
    messages.find(({ type }) => type === "pick-elements"),
    {
      channel: "mokly-frame-probe",
      version: 7,
      nonce: fake.sessionNonce,
      type: "pick-elements",
      requestId: 2,
      active: false,
    },
  );
  const after = fake.posts.length;
  const idleStop = fake.mounted.pickElements!(false);
  fake.expire();
  await idleStop;
  assert.equal(fake.posts.length, after);
});
