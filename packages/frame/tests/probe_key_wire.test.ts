import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { validFrameMessage } from "../dist/probe/frame_messages.js";
import { validHostMessage, type WireVersion } from "../dist/probe/schema.js";

import { envelope, envelopeText } from "./probe_envelope.js";
import { probeHarness } from "./probe_wire_fixture.js";

const nonce = "1".repeat(32);
const wire = (fields: object, version?: WireVersion) =>
  envelope(nonce, fields, version);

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

for (const version of [11, 10] as const) {
  test(`version ${version} accepts the full key set and rejects invalid or equivalent names`, () => {
    const request = (keys: unknown, spoken: WireVersion = version) =>
      wire({ type: "canvas-keys", requestId: 1, keys }, spoken);
    assert.equal(validHostMessage(request(fullList), nonce, version), true);
    assert.equal(validHostMessage(request([]), nonce, version), true);
    for (const earlier of [9, 8] as const)
      assert.equal(
        validHostMessage(request(["m"], earlier), nonce, earlier),
        false,
      );
    for (const keys of [
      [...fullList, "Mod+k"],
      ["Ctrl+k", "Ctrl+k"],
      ["Shift+?", "?"],
      ["Mod+Ctrl+k"],
      ["not-a-key"],
      [1],
    ])
      assert.equal(validHostMessage(request(keys), nonce, version), false);
    assert.equal(
      validHostMessage({ ...request(["m"]), extra: true }, nonce, version),
      false,
    );
  });

  test(`version ${version} key reports require the exact keydown fields and their types`, () => {
    const key = {
      type: "canvas-key",
      key: "2",
      code: "Digit2",
      shift: true,
      mod: null,
      repeat: true,
    };
    assert.equal(validFrameMessage(wire(key, version), nonce, version), true);
    for (const fields of [
      { key: 2 },
      { code: null },
      { shift: 1 },
      { mod: "alt" },
      { repeat: "true" },
      { extra: true },
    ])
      assert.equal(
        validFrameMessage(wire({ ...key, ...fields }, version), nonce, version),
        false,
      );
    for (const field of ["code", "shift", "mod", "repeat"]) {
      const missing: Record<string, unknown> = wire(key, version);
      delete missing[field];
      assert.equal(validFrameMessage(missing, nonce, version), false, field);
    }
    assert.equal(
      validFrameMessage(
        wire({ type: "canvas-key", key: "escape" }, version),
        nonce,
        version,
      ),
      false,
    );
    for (const earlier of [9, 8] as const)
      assert.equal(
        validFrameMessage(wire(key, earlier), nonce, earlier),
        false,
      );
  });

  test(`the version ${version} probe accepts a long key list without a published map and reports the newest matches`, async () => {
    const bundle = await readFile(
      new URL("../dist/browser/frame-probe.js", import.meta.url),
      "utf8",
    );
    const { send, messages, press } = keyProbe(bundle, version);
    const reply = (body: object) => wire(body, version);
    send({ type: "hello" });
    assert.deepEqual(messages(), [reply({ type: "ready" })]);
    send({ type: "canvas-keys", requestId: 1, keys: fullList });
    send({ type: "subscribe", requestId: 2, events: ["canvas-key"] });
    assert.deepEqual(messages(), [
      reply({ type: "ack", requestId: 1 }),
      reply({ type: "ack", requestId: 2 }),
    ]);
    assert.equal(
      press({
        key: "Z",
        code: "KeyZ",
        ctrlKey: true,
        shiftKey: true,
        repeat: true,
      }),
      false,
    );
    assert.deepEqual(messages(), [
      reply({
        type: "canvas-key",
        key: "Z",
        code: "KeyZ",
        mod: "ctrl",
        shift: true,
        repeat: true,
      }),
    ]);
    send({ type: "canvas-keys", requestId: 3, keys: ["3"] });
    assert.deepEqual(messages(), [reply({ type: "ack", requestId: 3 })]);
    assert.equal(
      press({ key: "Z", code: "KeyZ", ctrlKey: true, shiftKey: true }),
      false,
    );
    assert.equal(press({ key: "3", code: "Digit3", shiftKey: true }), true);
    assert.deepEqual(messages(), [
      reply({
        type: "canvas-key",
        key: "3",
        code: "Digit3",
        mod: null,
        shift: true,
        repeat: false,
      }),
    ]);
  });
}

function keyProbe(bundle: string, version?: WireVersion) {
  const probe = probeHarness(bundle, "?mokly-host=https://app.test", false);
  const send = (body: object) => probe.send(envelopeText(nonce, body, version));
  const messages = () =>
    probe.messages.splice(0).map(({ data }) => JSON.parse(data));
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
  return { send, messages, press, scrolls: probe.scrolls };
}

for (const version of [9, 8] as const) {
  test(`a version ${version} session keeps its fixed canvas keys and its own scroll rule, and ignores a key list`, async () => {
    const bundle = await readFile(
      new URL("../dist/browser/frame-probe.js", import.meta.url),
      "utf8",
    );
    const { send, messages, press, scrolls } = keyProbe(bundle, version);
    send({ type: "hello" });
    send({ type: "canvas-keys", requestId: 1, keys: ["m"] });
    send({ type: "scroll-by", deltaY: 10 });
    assert.deepEqual(scrolls, version === 9 ? [10] : []);
    send({ type: "subscribe", requestId: 1, events: ["canvas-key"] });
    assert.deepEqual(messages(), [
      wire({ type: "ready" }, version),
      wire({ type: "ack", requestId: 1 }, version),
    ]);

    for (const [input, key] of [
      [{ key: "=" }, "zoom-in"],
      [{ key: "-" }, "zoom-out"],
      [{ key: ")", code: "Digit0", shiftKey: true }, "zoom-100"],
      [{ key: "!", code: "Digit1", shiftKey: true }, "fit"],
      [{ key: "Escape" }, "escape"],
      [{ key: "/", code: "Slash" }, "search"],
    ] as const) {
      assert.equal(press(input), key === "search");
      assert.deepEqual(messages(), [
        wire({ type: "canvas-key", key }, version),
      ]);
    }
    assert.equal(press({ key: "m", code: "KeyM" }), false);
    assert.deepEqual(messages(), []);
  });
}
