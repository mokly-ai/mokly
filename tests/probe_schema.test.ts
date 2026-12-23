import assert from "node:assert/strict";
import test from "node:test";

import { validMessage } from "../packages/frame/dist/probe/frame_messages.js";
import {
  encodeMessage,
  type MessageBody,
  type WireVersion,
} from "../packages/frame/dist/probe/schema.js";
import { boundedJson } from "../packages/frame/dist/probe/values.js";
import { keyReport } from "../packages/frame/tests/canvas_key_report.js";
import {
  CURRENT_WIRE_VERSION,
  envelope,
  WIRE_VERSIONS,
} from "../packages/frame/tests/probe_envelope.js";

const nonce = "1".repeat(32),
  key = "a".repeat(64);
const box = { x: -2, y: 5, width: 10, height: 0 };
const model = {
  box,
  border: { top: 2, right: 2, bottom: 2, left: 2 },
  padding: { top: 6, right: 12, bottom: 6, left: 12 },
};
const messages: MessageBody[] = [
  { type: "hello" },
  { type: "ready" },
  { type: "list", requestId: 1 },
  {
    type: "boundaries",
    requestId: 2,
    boundaries: [{ key, ranges: [{ id: "r-0", boxes: [box] }] }],
  },
  { type: "highlight", requestId: 3, keys: [key], mode: "highlight" },
  { type: "scroll-to", requestId: 4, key },
  { type: "measure", requestId: 7, key },
  { type: "box-model", requestId: 7, boxModel: model },
  { type: "box-model", requestId: 8, boxModel: null },
  { type: "measure-content", requestId: 9 },
  { type: "content-box", requestId: 9, contentBox: box },
  { type: "content-box", requestId: 10, contentBox: null },
  {
    type: "subscribe",
    requestId: 5,
    events: ["hover", "click", "navigation", "pick-end", "geometry"],
  },
  { type: "ack", requestId: 6 },
  { type: "hover", key: null, boxes: [] },
  { type: "click", key, boxes: [box] },
  {
    type: "navigation",
    navigation: {
      screenPath: "details",
      fragment: "Section:1",
      target: { kind: "named", name: "Report.1" },
      activation: "middle",
    },
  },
  { type: "pick-end", reason: "escape" },
  { type: "geometry" },
  { type: "canvas-wheel", deltaY: -24, deltaMode: 1, x: -2, y: 5 },
  { type: "canvas-pinch", scale: 1.5, x: 14, y: 22 },
  { type: "canvas-focus", visible: false },
  { type: "canvas-blur" },
  { type: "error", requestId: null, code: "limit" },
  { type: "dispose" },
];
const earlier: readonly WireVersion[] = [4, 5, 6, 7, 8, 9];
// Version 10 gave `canvas-key` the keydown fields and added `canvas-keys`.
const earlierKey: MessageBody = { type: "canvas-key", key: "fit" };
const currentKey: MessageBody = keyReport("!", { code: "Digit1", shift: true });
const keyList: MessageBody = {
  type: "canvas-keys",
  requestId: 11,
  keys: ["Shift+1", "n"],
};
type Case = [name: string, body: MessageBody, versions: readonly WireVersion[]];
const cases: Case[] = [
  ...messages.map((body): Case => [
    body.type === "box-model" && body.boxModel === null
      ? "box-model null"
      : body.type === "content-box" && body.contentBox === null
        ? "content-box null"
        : body.type,
    body,
    WIRE_VERSIONS,
  ]),
  ["canvas-key of version 9 and earlier", earlierKey, earlier],
  ["canvas-key", currentKey, [CURRENT_WIRE_VERSION]],
  ["canvas-keys", keyList, [CURRENT_WIRE_VERSION]],
  ["scroll-by", { type: "scroll-by", deltaY: -20 }, [9, CURRENT_WIRE_VERSION]],
];
const wire = (body: object) => envelope(nonce, body);

for (const [name, body, versions] of cases) {
  test(`probe schema: ${name} accepts only its exact envelope`, () => {
    if (versions.includes(CURRENT_WIRE_VERSION)) {
      const current = boundedJson(encodeMessage(nonce, body));
      assert.deepEqual(current, wire(body));
      assert.ok(validMessage(current, nonce));
    }
    for (const version of versions) {
      const message = envelope(nonce, body, version);
      const valid = (value: unknown) => validMessage(value, nonce, version);
      assert.ok(valid(boundedJson(encodeMessage(nonce, body, version))));
      for (const mutation of [
        { extra: true },
        { nonce: "f".repeat(32) },
        { channel: "other" },
        { version: 3 },
        { nonce: "INVALID" },
        { type: "unknown" },
      ])
        assert.equal(valid({ ...message, ...mutation }), false);
      for (const field of Object.keys(message)) {
        const value: Record<string, unknown> = { ...message };
        delete value[field];
        assert.equal(valid(value), false);
      }
    }
  });
}

test("each canvas-key body is valid only in the versions of its shape", () => {
  for (const body of [currentKey, keyList])
    for (const version of earlier)
      assert.equal(
        validMessage(envelope(nonce, body, version), nonce, version),
        false,
      );
  assert.equal(validMessage(wire(earlierKey), nonce), false);
});

test("probe rejects malformed envelopes before parsing and counts UTF-8 bytes", () => {
  for (const value of [
    null,
    {},
    [],
    new Uint8Array(2),
    "{",
    " ".repeat(262145),
    `"${"é".repeat(131072)}"`,
  ])
    assert.equal(boundedJson(value), undefined);
  assert.equal(boundedJson(`"${"é".repeat(131071)}"`), "é".repeat(131071));
});

test("box-model rejects unknown fields, missing sides and invalid numeric bounds", () => {
  for (const boxModel of [
    { ...model, extra: 1 },
    { ...model, box: { ...box, extra: 1 } },
    { ...model, border: { ...model.border, extra: 1 } },
    { ...model, padding: { ...model.padding, extra: 1 } },
    { ...model, border: { top: 2, right: 2, bottom: 2 } },
    { ...model, padding: { top: 6, right: 12, bottom: 6 } },
    { ...model, border: { ...model.border, top: -1 } },
    { ...model, padding: { ...model.padding, left: 1000001 } },
    { ...model, box: { ...box, width: -1 } },
    { ...model, box: { ...box, x: -1000001 } },
    { ...model, padding: { ...model.padding, top: "6" } },
    { ...model, border: { ...model.border, right: NaN } },
    { ...model, border: { ...model.border, bottom: Infinity } },
  ])
    assert.equal(
      validMessage(wire({ type: "box-model", requestId: 1, boxModel })),
      false,
      JSON.stringify(boxModel),
    );
});

test("content-box rejects extra box fields and out-of-bounds coordinates and dimensions", () => {
  for (const contentBox of [
    { ...box, extra: true },
    { ...box, x: -1_000_001 },
    { ...box, width: 1_000_001 },
  ])
    assert.equal(
      validMessage(wire({ type: "content-box", requestId: 1, contentBox })),
      false,
    );
});

test("probe recursively rejects unknown fields, invalid geometry and duplicate identities", () => {
  const boundaries = (value: unknown) =>
    validMessage(wire({ type: "boundaries", requestId: 1, boundaries: value }));
  const item = { key, ranges: [{ id: "r-0", boxes: [box] }] };
  assert.ok(boundaries([item]));
  for (const invalid of [
    [{ ...item, html: "text" }],
    [{ ...item, ranges: [{ ...item.ranges[0], selector: "div" }] }],
    [{ ...item, ranges: [{ id: "r-0", boxes: [{ ...box, text: "secret" }] }] }],
    [item, item],
    [{ ...item, ranges: [item.ranges[0], item.ranges[0]] }],
    [{ ...item, ranges: [{ id: `r-${"1".repeat(15)}`, boxes: [] }] }],
  ])
    assert.equal(boundaries(invalid), false);
  for (const field of ["x", "y", "width", "height"])
    for (const number of [
      NaN,
      Infinity,
      -Infinity,
      1000001,
      "1",
      null,
      ...(field === "width" || field === "height" ? [-1] : [-1000001]),
    ])
      assert.equal(
        boundaries([
          {
            ...item,
            ranges: [{ id: "r-0", boxes: [{ ...box, [field]: number }] }],
          },
        ]),
        false,
      );
  assert.equal(
    boundaries([
      { ...item, ranges: [{ id: "r-0", boxes: Array(65).fill(box) }] },
    ]),
    false,
  );
  assert.equal(
    validMessage(wire({ type: "hover", key: null, boxes: [box] })),
    false,
  );
});

test("probe enforces key/range/box totals without truncation", () => {
  const keys = Array.from({ length: 1025 }, (_, index) =>
    index.toString(16).padStart(64, "0"),
  );
  const boundaries = keys.map((key) => ({ key, ranges: [] }));
  const valid = (items: unknown) =>
    validMessage(wire({ type: "boundaries", requestId: 1, boundaries: items }));
  assert.ok(valid(boundaries.slice(0, 1024)));
  assert.equal(valid(boundaries), false);
  const ranges = Array.from({ length: 4097 }, (_, index) => ({
    id: `r-${index}`,
    boxes: [],
  }));
  assert.ok(valid([{ key, ranges: ranges.slice(0, 4096) }]));
  assert.equal(valid([{ key, ranges }]), false);
  const many = Array.from({ length: 129 }, (_, index) => ({
    id: `r-${index}`,
    boxes: Array(64).fill(box),
  }));
  assert.ok(valid([{ key, ranges: many.slice(0, 128) }]));
  assert.equal(valid([{ key, ranges: many }]), false);
  for (const invalid of [
    { keys: [key, key], mode: "pick" },
    { keys: [key], mode: "off" },
    { keys, mode: "highlight" },
  ])
    assert.equal(
      validMessage(wire({ type: "highlight", requestId: 1, ...invalid })),
      false,
    );
  for (const requestId of [0, -1, 0.5, "1", Number.MAX_SAFE_INTEGER + 1])
    assert.equal(validMessage(wire({ type: "list", requestId })), false);
  assert.equal(
    validMessage(
      wire({ type: "subscribe", requestId: 1, events: ["hover", "hover"] }),
    ),
    false,
  );
});

test("navigation permits bounded logical metadata only", () => {
  const base = {
    screenPath: "screen",
    target: { kind: "self" },
    activation: "primary",
  };
  for (const mutation of [
    { screenPath: "a".repeat(257) },
    { fragment: "#section" },
    { fragment: "a".repeat(257) },
    { target: { kind: "self", name: "other" } },
    { target: { kind: "named", name: " invalid" } },
    { target: { kind: "named", name: "a".repeat(257) } },
    { href: "/static/home.html" },
    { activation: "contextmenu" },
  ])
    assert.equal(
      validMessage(
        wire({ type: "navigation", navigation: { ...base, ...mutation } }),
      ),
      false,
    );
  for (const kind of ["self", "top", "parent", "blank"])
    assert.ok(
      validMessage(
        wire({ type: "navigation", navigation: { ...base, target: { kind } } }),
      ),
    );
});
