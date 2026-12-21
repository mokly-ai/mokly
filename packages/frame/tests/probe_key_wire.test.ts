import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { validFrameMessage } from "../dist/probe/frame_messages.js";
import { encodeMessage, validHostMessage } from "../dist/probe/schema.js";

import { probeHarness } from "./probe_wire_fixture.js";

const nonce = "1".repeat(32);
const wire = (fields: object, version = 9) => ({
  channel: "mokly-frame-probe",
  version,
  nonce,
  ...fields,
});

const values = [
  ..."abcdefghijklmnopqrstuvwxyz0123456789/?+=-",
  "Escape",
  "Enter",
  "Space",
  "F6",
];
const shifted = values.filter(
  (key) => !["/", "?", "+", "=", "-", "Escape"].includes(key),
);
const fullList = ["", "Mod+", "Ctrl+"].flatMap((mod) => [
  ...values.map((key) => mod + key),
  ...shifted.map((key) => mod + "Shift+" + key),
]);

test("version 9 accepts the full key set and rejects invalid or equivalent names", () => {
  const request = (keys: unknown, version = 9) =>
    wire({ type: "canvas-keys", requestId: 1, keys }, version);
  assert.equal(validHostMessage(request(fullList), nonce, 9), true);
  assert.equal(validHostMessage(request([]), nonce, 9), true);
  assert.equal(validHostMessage(request(["m"], 8), nonce, 8), false);
  for (const keys of [
    [...fullList, "Mod+k"],
    ["Ctrl+k", "Ctrl+k"],
    ["Shift+?", "?"],
    ["Mod+Ctrl+k"],
    ["not-a-key"],
    [1],
  ])
    assert.equal(validHostMessage(request(keys), nonce, 9), false);
  assert.equal(
    validHostMessage({ ...request(["m"]), extra: true }, nonce, 9),
    false,
  );
});

test("version 9 key reports require the exact keydown fields and their types", () => {
  const key = {
    type: "canvas-key",
    key: "2",
    code: "Digit2",
    shift: true,
    mod: null,
    repeat: true,
  };
  assert.equal(validFrameMessage(wire(key), nonce, 9), true);
  for (const fields of [
    { key: 2 },
    { code: null },
    { shift: 1 },
    { mod: "alt" },
    { repeat: "true" },
    { extra: true },
  ])
    assert.equal(
      validFrameMessage(wire({ ...key, ...fields }), nonce, 9),
      false,
    );
  for (const field of ["code", "shift", "mod", "repeat"]) {
    const missing: Record<string, unknown> = wire(key);
    delete missing[field];
    assert.equal(validFrameMessage(missing, nonce, 9), false, field);
  }
  assert.equal(
    validFrameMessage(wire({ type: "canvas-key", key: "escape" }), nonce, 9),
    false,
  );
  assert.equal(validFrameMessage(wire(key, 8), nonce, 8), false);
});

test("the built probe accepts a long key list without a published map and reports the newest matches", async () => {
  const bundle = await readFile(
    new URL("../dist/browser/frame-probe.js", import.meta.url),
    "utf8",
  );
  const probe = probeHarness(bundle, "?mokly-host=https://app.test", false);
  const send = (body: Parameters<typeof encodeMessage>[1]) =>
    probe.send(encodeMessage(nonce, body, 9));
  const messages = () =>
    probe.messages.splice(0).map(({ data }) => JSON.parse(data));
  send({ type: "hello" });
  assert.deepEqual(messages(), [wire({ type: "ready" })]);
  send({ type: "canvas-keys", requestId: 1, keys: fullList });
  send({ type: "subscribe", requestId: 2, events: ["canvas-key"] });
  assert.deepEqual(messages(), [
    wire({ type: "ack", requestId: 1 }),
    wire({ type: "ack", requestId: 2 }),
  ]);
  const press = (input: KeyboardEventInit) => {
    let prevented = false;
    const event = {
      altKey: false,
      ctrlKey: false,
      metaKey: false,
      shiftKey: false,
      repeat: false,
      ...input,
      target: null,
      composedPath: () => [],
      get defaultPrevented() {
        return prevented;
      },
      preventDefault: () => {
        prevented = true;
      },
    } as unknown as KeyboardEvent;
    probe.documentListeners.get("keydown")?.(event);
    probe.listeners.get("keydown")?.(event);
    return prevented;
  };
  assert.equal(
    press({
      key: "Z",
      code: "KeyZ",
      ctrlKey: true,
      shiftKey: true,
      repeat: true,
    }),
    true,
  );
  assert.deepEqual(messages(), [
    wire({
      type: "canvas-key",
      key: "Z",
      code: "KeyZ",
      mod: "ctrl",
      shift: true,
      repeat: true,
    }),
  ]);
  send({ type: "canvas-keys", requestId: 3, keys: ["3"] });
  assert.deepEqual(messages(), [wire({ type: "ack", requestId: 3 })]);
  assert.equal(
    press({ key: "Z", code: "KeyZ", ctrlKey: true, shiftKey: true }),
    false,
  );
  assert.equal(press({ key: "3", code: "Digit3", shiftKey: true }), true);
  assert.deepEqual(messages(), [
    wire({
      type: "canvas-key",
      key: "3",
      code: "Digit3",
      mod: null,
      shift: true,
      repeat: false,
    }),
  ]);
});
