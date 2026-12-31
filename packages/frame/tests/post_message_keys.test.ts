import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";

import { fakeFrame, frameView } from "../../../tests/helpers/fake_frame.js";
import { postMessageAdapter } from "../dist/adapters/post_message_adapter.js";
import type { FrameEvent } from "../dist/frame_adapter.js";
import { encodeMessage, type MessageBody } from "../dist/probe/schema.js";

import { keyReport } from "./canvas_key_report.js";

async function mount(
  t: TestContext,
  version: 8 | 9 | 10 | 11,
  canvasKeys?: readonly string[],
) {
  const fake = fakeFrame();
  const events: FrameEvent[] = [];
  const ready = postMessageAdapter({
    frameOrigin: "https://frames.test",
  }).mount(fake.frame, {
    ...frameView,
    usage: { status: "unavailable" },
    canvasInput: true,
    ...(canvasKeys === undefined ? {} : { canvasKeys }),
    onEvent: (event) => events.push(event),
  });
  fake.load();
  const nonce = fake.nonce();
  const send = (body: MessageBody) =>
    fake.raw(encodeMessage(nonce, body, version));
  const afterHello = fake.posts.length;
  send({ type: "ready" });
  const frame = await ready;
  t.after(frame.dispose);
  const requests = () =>
    fake.posts.slice(afterHello).map(({ data }) => JSON.parse(data));
  const ack = (requestId: number) => send({ type: "ack", requestId });
  return { frame, events, nonce, requests, send, ack };
}

for (const version of [11, 10] as const) {
  test(`version ${version} installs the list before subscribing and sends only the newest waiting replacement`, async (t) => {
    const { frame, events, nonce, requests, send, ack } = await mount(
      t,
      version,
      ["m", "Mod+k", "Ctrl+k", "Shift++", "+", "m", "invalid"],
    );
    const request = (requestId: number, fields: object) => ({
      channel: "mokly-frame-probe",
      version,
      nonce,
      requestId,
      ...fields,
    });
    assert.deepEqual(
      requests().map(({ type }) => type),
      ["canvas-keys", "subscribe"],
    );
    assert.deepEqual(
      requests()[0],
      request(1, {
        type: "canvas-keys",
        keys: ["m", "Mod+k", "Ctrl+k", "Shift++"],
      }),
    );
    ack(1);
    ack(2);
    const mobile = keyReport("m", { code: "KeyM" });
    send(mobile);
    assert.deepEqual(events.splice(0), [mobile]);

    const sending = frame.canvasKeys!(["F6"]);
    const replaced = frame.canvasKeys!(["n"]);
    const latest = frame.canvasKeys!(["3"]);
    const completed = Promise.allSettled([sending, latest]);
    assert.deepEqual(await replaced, undefined);
    assert.deepEqual(requests().slice(2), [
      request(3, { type: "canvas-keys", keys: ["F6"] }),
    ]);
    send(mobile);
    send(keyReport("F6", { code: "F6" }));
    assert.deepEqual(events, []);
    ack(3);
    await sending;
    assert.deepEqual(requests().slice(3), [
      request(4, { type: "canvas-keys", keys: ["3"] }),
    ]);
    ack(4);
    assert.deepEqual(await completed, [
      { status: "fulfilled", value: undefined },
      { status: "fulfilled", value: undefined },
    ]);
    const digit = keyReport("3", { code: "Digit3", shift: true, repeat: true });
    send(digit);
    assert.deepEqual(events, [digit]);
  });
}

for (const version of [9, 8] as const) {
  test(`version ${version} retains its six values and filters them without a wire key list`, async (t) => {
    const { frame, events, requests, send, ack } = await mount(t, version);
    assert.equal(frame.scrollBy !== undefined, version === 9);
    const fixed = [
      { type: "canvas-key", key: "zoom-in" },
      { type: "canvas-key", key: "zoom-out" },
      { type: "canvas-key", key: "zoom-100" },
      { type: "canvas-key", key: "fit" },
      { type: "canvas-key", key: "escape" },
      { type: "canvas-key", key: "search" },
    ] as const;
    ack(1);
    for (const event of fixed) send(event);
    assert.deepEqual(events.splice(0), fixed);
    await frame.canvasKeys!(["Mod+k", "Escape"]);
    assert.deepEqual(
      requests().map(({ type, version }) => [type, version]),
      [["subscribe", version]],
    );
    for (const event of [...fixed, fixed[4]]) send(event);
    assert.deepEqual(events.splice(0), [fixed[4], fixed[5], fixed[4]]);
    await frame.canvasKeys!(["Shift+Escape", "Shift++"]);
    for (const event of fixed) send(event);
    assert.deepEqual(events, [fixed[0], fixed[4]]);
  });
}
