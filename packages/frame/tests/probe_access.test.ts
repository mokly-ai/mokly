import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { accessWorkerPath } from "../dist/access/paths.js";
import { encodeMessage } from "../dist/probe/schema.js";

import { frameOrigin, pageTransition } from "./access_adapter_fixture.js";
import { probeHarness } from "./probe_wire_fixture.js";

const bundle = readFileSync(
  new URL("../dist/browser/frame-probe.js", import.meta.url),
  "utf8",
);
const host = "https://app.test";
const query = `?mokly-host=${encodeURIComponent(host)}`;
const nonce = "a".repeat(32);
const hello = encodeMessage(nonce, { type: "hello" });
const ready = { data: encodeMessage(nonce, { type: "ready" }), origin: host };

test("the probe asks once after ready when its own access worker controls the document", () => {
  const probe = probeHarness(bundle, query);
  probe.control(frameOrigin + accessWorkerPath);
  probe.send(hello, "https://wrong.test");
  assert.deepEqual(probe.messages, []);
  probe.send(hello);
  const request = {
    data: JSON.stringify({
      channel: "mokly-frame-access",
      version: 1,
      type: "request",
      controlled: true,
    }),
    origin: host,
  };
  assert.deepEqual(probe.messages, [ready, request]);

  probe.listeners.get("pagehide")?.(pageTransition("pagehide"));
  probe.send(hello);
  assert.deepEqual(probe.messages, [ready, request, ready]);
  probe.send(encodeMessage(nonce, { type: "dispose" }));
});

test("the probe never asks if another worker or no worker controls its first handshake", () => {
  for (const worker of [undefined, `${frameOrigin}/other.js`]) {
    const probe = probeHarness(bundle, query);
    if (worker) probe.control(worker);
    probe.send(hello);
    assert.deepEqual(probe.messages, [ready]);

    probe.control(frameOrigin + accessWorkerPath);
    probe.send(hello);
    assert.deepEqual(probe.messages, [ready, ready]);
    probe.send(encodeMessage(nonce, { type: "dispose" }));
  }
});
