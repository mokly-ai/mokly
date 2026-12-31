import assert from "node:assert/strict";
import test from "node:test";

import { validFrameMessage } from "../dist/probe/frame_messages.js";
import { validHostMessage } from "../dist/probe/schema.js";

import { envelope } from "./probe_envelope.js";
import {
  liveProbe,
  liveStart,
  putLiveMap,
  validMap,
} from "./probe_live_fixture.js";

const ready = { type: "live-state", state: "ready" } as const;
const failed = { type: "live-state", state: "failed" } as const;
const accepted = { type: "ack", requestId: 1 } as const;
const refused = { type: "error", requestId: 1, code: "unavailable" } as const;

test("only version 11 accepts the exact start and outcome messages", () => {
  const nonce = "1".repeat(32);
  for (const [body, valid] of [
    [liveStart, validHostMessage],
    [ready, validFrameMessage],
    [failed, validFrameMessage],
  ] as const) {
    const message = envelope(nonce, body, 11);
    assert.equal(valid(message, nonce, 11), true);
    assert.equal(valid({ ...message, extra: true }, nonce, 11), false);
    for (const field of Object.keys(body)) {
      const incomplete = { ...message };
      delete incomplete[field];
      assert.equal(valid(incomplete, nonce, 11), false);
    }
    for (const version of [10, 9, 8, 7, 6, 5, 4] as const)
      assert.equal(
        valid(envelope(nonce, body, version), nonce, version),
        false,
      );
  }
});

test("the probe acks before loading one runtime and reports one failure after ready", async (t) => {
  const frame = liveProbe(
    t,
    `
    let reportFailure;
    let reportEntered;
    let releaseStart;
    export const entered = new Promise((resolve) => { reportEntered = resolve; });
    export async function start({ data, failed }) {
      if (data.title !== "Live layout") throw new Error("Missing start data");
      reportFailure = failed;
      await new Promise((resolve) => {
        releaseStart = resolve;
        reportEntered();
      });
    }
    export function release() { releaseStart(); }
    export function failTwice() {
      reportFailure();
      reportFailure();
    }
  `,
  );
  putLiveMap(frame.doc);
  frame.doc.head.insertAdjacentHTML(
    "afterbegin",
    '<base href="https://other.test/path/">',
  );
  frame.assertReply(
    { type: "list", requestId: 1 },
    { type: "boundaries", requestId: 1, boundaries: [] },
  );
  assert.deepEqual(frame.requested, []);
  frame.assertReply(
    { ...liveStart, requestId: 2 },
    { ...accepted, requestId: 2 },
  );
  frame.assertReply(
    { ...liveStart, requestId: 3 },
    { ...refused, requestId: 3 },
  );
  const runtime: {
    entered?: unknown;
    release?: unknown;
    failTwice?: unknown;
  } = await frame.load();
  assert.ok(runtime.entered instanceof Promise);
  assert.ok(typeof runtime.release === "function");
  assert.ok(typeof runtime.failTwice === "function");
  await runtime.entered;
  assert.deepEqual(frame.reports, [frame.report({ ...refused, requestId: 3 })]);
  runtime.release();
  assert.deepEqual(await frame.outcome, frame.report(ready).data);
  runtime.failTwice();
  assert.deepEqual(frame.reports.slice(1), [
    frame.report(ready),
    frame.report(failed),
  ]);
  assert.deepEqual(frame.requested, [
    "https://frames.test/static/mokly-generated/mokly.live/fixture.mjs",
  ]);
  frame.assertReply(
    { ...liveStart, requestId: 4 },
    { ...refused, requestId: 4 },
  );
  frame.assertReply(
    { type: "list", requestId: 5 },
    { ...refused, requestId: 5 },
  );
});

test("a publication without a live map refuses the start and keeps its static inspection", (t) => {
  const frame = liveProbe(t);
  frame.assertReply(liveStart, refused);
  frame.assertReply(
    { type: "list", requestId: 2 },
    { type: "boundaries", requestId: 2, boundaries: [] },
  );
  assert.deepEqual(frame.requested, []);
});

test("a start refuses a duplicate, malformed, misplaced, oversized or unsupported map", (t) => {
  const frame = liveProbe(t);
  const reject = (requestId: number) =>
    frame.assertReply({ ...liveStart, requestId }, { ...refused, requestId });
  const first = putLiveMap(frame.doc);
  const second = putLiveMap(frame.doc);
  reject(1);
  second.remove();
  frame.doc.body.append(first);
  reject(2);
  first.remove();
  const malformed = putLiveMap(frame.doc);
  malformed.content.textContent = "[";
  reject(3);
  malformed.remove();
  for (const [index, map] of [
    { ...validMap, version: 2 },
    { ...validMap, data: [] },
    { ...validMap, extra: true },
    { ...validMap, data: { text: "é".repeat(131_072) } },
  ].entries()) {
    const node = putLiveMap(frame.doc, map);
    reject(4 + index);
    node.remove();
  }
  assert.deepEqual(frame.requested, []);
});

test("a start refuses module addresses outside the relative live file namespace", (t) => {
  const frame = liveProbe(t);
  for (const [index, module] of [
    "https://frames.test/static/mokly-generated/mokly.live/fixture.mjs",
    "//other.test/static/mokly-generated/mokly.live/fixture.mjs",
    "../mokly.live-other/fixture.mjs",
    "../mokly.live/../entry.mjs",
    "../mokly.live/",
    "../mokly.live/one%2ftwo.mjs",
  ].entries()) {
    const node = putLiveMap(frame.doc, { ...validMap, module });
    const requestId = index + 1;
    frame.assertReply({ ...liveStart, requestId }, { ...refused, requestId });
    node.remove();
  }
  assert.deepEqual(frame.requested, []);
});

for (const [cause, module] of [
  ["does not load", undefined],
  ["has no start function", "export const start = 1;"],
  [
    "rejects its first render",
    'export async function start() { throw new Error("render"); }',
  ],
] as const)
  test(`a runtime that ${cause} reports failed after the ack without a probe map`, async (t) => {
    const frame = liveProbe(t, module);
    frame.doc.querySelector("template")!.remove();
    frame.doc.body.innerHTML = "<p>Static layout</p>";
    putLiveMap(frame.doc);
    frame.assertReply(liveStart, accepted);
    assert.deepEqual(await frame.outcome, frame.report(failed).data);
    assert.equal(frame.doc.body.textContent, "Static layout");
  });

for (const version of [10, 9, 8] as const)
  test(`a version ${version} viewer keeps static inspection and ignores live-start`, (t) => {
    const frame = liveProbe(t, undefined, version);
    putLiveMap(frame.doc);
    frame.reports.length = 0;
    frame.send(liveStart);
    frame.send({ type: "hello" }, 11);
    frame.send(liveStart, 11);
    assert.deepEqual(frame.reports, []);
    frame.assertReply(
      { type: "list", requestId: 1 },
      { type: "boundaries", requestId: 1, boundaries: [] },
    );
    assert.deepEqual(frame.requested, []);
  });
