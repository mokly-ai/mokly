import assert from "node:assert/strict";
import test from "node:test";

import { validFrameMessage } from "../dist/probe/frame_messages.js";
import { validHostMessage, type WireVersion } from "../dist/probe/schema.js";

const nonce = "1".repeat(32);
const key = "a".repeat(64);
const box = { x: -1_000_000, y: 1_000_000, width: 0, height: 1_000_000 };
const wire = (body: object, version: WireVersion) => ({
  channel: "mokly-frame-probe",
  version,
  nonce,
  ...body,
});
const host = (body: object, version: WireVersion = 7) =>
  validHostMessage(wire(body, version), nonce, version);
const frame = (body: object, version: WireVersion = 7) =>
  validFrameMessage(wire(body, version), nonce, version);

test("version 7 element requests and replies take their exact fields and direction", () => {
  for (const body of [
    { type: "list-layers" },
    { type: "check-elements", count: 0, tagChecksum: 0 },
    { type: "list-elements", elements: [] },
    { type: "measure-element", element: 0 },
    { type: "scroll-to-element", element: 0 },
    { type: "pick-elements", active: false },
    { type: "element-boundaries", boundaries: [] },
    { type: "element-layers", layers: [], places: [] },
  ]) {
    const message = { ...body, requestId: 1 };
    const response = body.type.startsWith("element-");
    const validate = response ? frame : host;
    const opposite = response ? host : frame;
    assert.equal(validate(message), true, body.type);
    assert.equal(opposite(message), false, body.type);
    for (const version of [4, 5, 6] as const)
      assert.equal(validate(message, version), false, body.type);
    assert.equal(validate({ ...message, requestId: 0 }), false, body.type);
    assert.equal(validate({ ...message, selector: "div" }), false, body.type);
    for (const field of Object.keys(message)) {
      const incomplete: Record<string, unknown> = { ...message };
      delete incomplete[field];
      assert.equal(
        validate(incomplete),
        false,
        `${body.type} without ${field}`,
      );
    }
  }
});

test("an Inspect request takes exactly a request ID and a boolean in wire versions 6 and 7", () => {
  const message = { type: "inspect", requestId: 1, on: true };
  assert.equal(host(message), true);
  assert.equal(host(message, 6), true);
  assert.equal(host({ ...message, on: false }), true);
  assert.equal(frame(message), false);
  assert.equal(host(message, 5), false);
  for (const [name, invalid] of [
    ["extra field", { ...message, extra: true }],
    ["missing on", { type: "inspect", requestId: 1 }],
    ["missing request ID", { type: "inspect", on: true }],
    ["invalid request ID", { ...message, requestId: 0 }],
    ["string on", { ...message, on: "true" }],
    ["numeric on", { ...message, on: 1 }],
    ["null on", { ...message, on: null }],
  ] as const)
    assert.equal(host(invalid), false, name);
});

test("element checks and single-element requests accept only bounded integers", () => {
  const check = {
    type: "check-elements",
    requestId: 1,
    count: 1_000_000,
    tagChecksum: 4_294_967_295,
  };
  assert.equal(host(check), true);
  for (const [field, max] of [
    ["count", 1_000_000],
    ["tagChecksum", 4_294_967_295],
  ] as const) {
    for (const invalid of [-1, 0.5, max + 1, "1", null, Infinity])
      assert.equal(host({ ...check, [field]: invalid }), false, field);
  }
  // A session id reaches 2^53 - 1, and a map number of the converter is 0.
  for (const type of ["measure-element", "scroll-to-element"]) {
    for (const element of [0, 9_007_199_254_740_991])
      assert.equal(host({ type, requestId: 1, element }), true, type);
    for (const element of [-1, 0.5, 9_007_199_254_740_992, "0", NaN])
      assert.equal(host({ type, requestId: 1, element }), false, type);
  }
  assert.equal(
    host({ type: "pick-elements", requestId: 1, active: true }),
    true,
  );
  for (const active of [0, "true", null])
    assert.equal(host({ type: "pick-elements", requestId: 1, active }), false);
});

test("an element list accepts 1,024 unique numbers in any order", () => {
  const elements = Array.from({ length: 1024 }, (_, index) => 999_999 - index);
  const list = (elements: unknown) =>
    host({ type: "list-elements", requestId: 1, elements });
  assert.equal(list(elements), true);
  assert.equal(list([9_007_199_254_740_991, 0]), true);
  for (const invalid of [
    [...elements, 0],
    [1, 1],
    [9_007_199_254_740_992],
    [0.5],
    ["1"],
    null,
  ])
    assert.equal(list(invalid), false);
});

test("element boundaries enforce order, box shape, and both box limits", () => {
  const result = (boundaries: unknown) =>
    frame({ type: "element-boundaries", requestId: 1, boundaries });
  const items = Array.from({ length: 1024 }, (_, element) => ({
    element,
    boxes: element < 128 ? Array.from({ length: 64 }, () => box) : [],
  }));
  assert.equal(result(items), true);
  const [first, second] = items;
  for (const invalid of [
    [...items, { element: 1024, boxes: [] }],
    [...items.slice(0, 128), { element: 128, boxes: [box] }],
    [{ element: 1, boxes: Array.from({ length: 65 }, () => box) }],
    [second, first],
    [first, first],
    [{ ...first, element: 9_007_199_254_740_992 }],
    [{ ...first, tag: "a" }],
    [{ element: 0, boxes: [{ ...box, x: -1_000_001 }] }],
    [{ element: 0, boxes: [{ ...box, width: -1 }] }],
    [{ element: 0, boxes: [{ ...box, attribute: "value" }] }],
  ])
    assert.equal(result(invalid), false);
});

test("version 7 pointer events accept element zero and keep exact null-key rules", () => {
  for (const type of ["hover", "click"]) {
    const event = { type, key, boxes: [box] };
    assert.equal(frame(event), true);
    assert.equal(frame({ ...event, element: 0 }), true);
    for (const element of [-1, 0.5, 9_007_199_254_740_992, "1", null])
      assert.equal(frame({ ...event, element }), false);
    assert.equal(frame({ ...event, element: 0, input: "pointer" }), false);
    assert.equal(frame({ ...event, key: null, element: 0 }), false);

    const noInstance = { type, key: null, boxes: [] };
    assert.equal(frame({ ...noInstance, element: 999_999 }), true);
    assert.equal(frame(noInstance), type === "hover");
    for (const version of [4, 5, 6] as const) {
      assert.equal(frame(event, version), true);
      assert.equal(frame({ ...event, element: 0 }, version), false);
      assert.equal(frame({ ...noInstance, element: 0 }, version), false);
      assert.equal(frame(noInstance, version), type === "hover");
    }
  }
});
