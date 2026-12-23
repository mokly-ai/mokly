import assert from "node:assert/strict";
import test from "node:test";

import {
  validFrameMessage,
  validMessage,
} from "../dist/probe/frame_messages.js";
import { validHostMessage, type WireVersion } from "../dist/probe/schema.js";

import { CURRENT_WIRE_VERSION, envelope } from "./probe_envelope.js";

const nonce = "1".repeat(32);
const wire = (fields: object, version?: WireVersion) =>
  envelope(nonce, fields, version);
const valid = (fields: object, version: WireVersion = CURRENT_WIRE_VERSION) =>
  validMessage(wire(fields, version), undefined, version);

test("canvas pointer messages enforce signed coordinate and wheel delta bounds", () => {
  const wheel = {
    type: "canvas-wheel",
    x: -1_000_000,
    y: 1_000_000,
    deltaMode: 0,
    deltaY: -1_000_000,
  };
  const pinch = { type: "canvas-pinch", x: 1_000_000, y: -1_000_000, scale: 2 };
  for (const [body, fields] of [
    [wheel, ["x", "y", "deltaY"]],
    [pinch, ["x", "y"]],
  ] as const) {
    for (const field of fields) {
      for (const value of [-1_000_000, 1_000_000])
        assert.equal(
          valid({ ...body, [field]: value }),
          true,
          `${body.type} ${field} ${value}`,
        );
      for (const value of [
        -1_000_001,
        1_000_001,
        NaN,
        -Infinity,
        Infinity,
        "1",
        null,
      ])
        assert.equal(
          valid({ ...body, [field]: value }),
          false,
          `${body.type} ${field} ${value}`,
        );
    }
  }
});

test("canvas scale and wheel units use their exact ranges", () => {
  const wheel = { type: "canvas-wheel", x: 0, y: 0, deltaY: 10 };
  const pinch = { type: "canvas-pinch", x: 0, y: 0 };
  for (const deltaMode of [0, 1, 2])
    assert.equal(valid({ ...wheel, deltaMode }), true);
  for (const deltaMode of [-1, 0.5, 3, Infinity, "1"])
    assert.equal(valid({ ...wheel, deltaMode }), false, String(deltaMode));
  for (const scale of [Number.MIN_VALUE, 1_000_000])
    assert.equal(valid({ ...pinch, scale }), true);
  for (const scale of [0, -1, 1_000_001, NaN, Infinity, "1"])
    assert.equal(valid({ ...pinch, scale }), false, String(scale));
});

test("canvas key and focus wire values reject names and booleans of the wrong type", () => {
  for (const key of [
    "zoom-in",
    "zoom-out",
    "zoom-100",
    "fit",
    "escape",
    "search",
  ])
    assert.equal(valid({ type: "canvas-key", key }, 8), true, key);
  // A DOM key name is not a wire value.
  for (const key of ["+", "Escape", "other", null, 1])
    assert.equal(valid({ type: "canvas-key", key }, 8), false, String(key));
  for (const visible of [true, false])
    assert.equal(valid({ type: "canvas-focus", visible }), true);
  for (const visible of [1, "true", null])
    assert.equal(valid({ type: "canvas-focus", visible }), false);
});

test("canvas scroll and press messages take their exact fields in versions 5 and 6", () => {
  const scroll = {
    type: "canvas-scroll",
    deltaX: -1_000_000,
    deltaY: 1_000_000,
    deltaMode: 2,
  };
  for (const version of [5, 6] as const) {
    assert.equal(valid(scroll, version), true);
    assert.equal(valid({ type: "canvas-press" }, version), true);
    for (const field of ["deltaX", "deltaY"])
      for (const value of [1_000_001, NaN, "1", null])
        assert.equal(
          valid({ ...scroll, [field]: value }, version),
          false,
          `${field} ${value}`,
        );
    assert.equal(valid({ ...scroll, deltaMode: 3 }, version), false);
    assert.equal(valid({ ...scroll, x: 0 }, version), false);
    assert.equal(valid({ type: "canvas-press", button: 0 }, version), false);
  }
  assert.equal(valid({ type: "canvas-blur" }, 4), true);
  assert.equal(valid(scroll, 4), false);
  assert.equal(valid({ type: "canvas-press" }, 4), false);
});

test("a version 8 frame pointer has exact, bounded fields and a complete point or no point", () => {
  const pointer = {
    type: "canvas-pointer",
    x: -1_000_000,
    y: 1_000_000,
    scrollX: 1_000_000,
    scrollY: -1_000_000,
  };
  const validPointer = (fields: object) =>
    validFrameMessage(wire(fields, 8), undefined, 8);
  assert.equal(validPointer(pointer), true);
  assert.equal(validPointer({ ...pointer, x: null, y: null }), true);
  assert.equal(validHostMessage(wire(pointer, 8), undefined, 8), false);
  assert.equal(validPointer({ ...pointer, extra: 1 }), false);
  for (const field of ["x", "y", "scrollX", "scrollY"] as const) {
    const missing: Record<string, unknown> = wire(pointer, 8);
    delete missing[field];
    assert.equal(
      validFrameMessage(missing, undefined, 8),
      false,
      `missing ${field}`,
    );
    for (const value of [-1_000_001, 1_000_001, Infinity, NaN, "1", null]) {
      assert.equal(
        validPointer({ ...pointer, [field]: value }),
        false,
        `${field}: ${value}`,
      );
    }
  }
  for (const version of [4, 5, 6, 7] as const)
    assert.equal(
      validFrameMessage(wire(pointer, version), undefined, version),
      false,
    );
});

test("probe subscribe accepts the full list of names for its version and rejects unknown and duplicate names", () => {
  const version4 = [
    "hover",
    "click",
    "navigation",
    "pick-end",
    "geometry",
    "canvas-wheel",
    "canvas-pinch",
    "canvas-key",
    "canvas-focus",
    "canvas-blur",
  ];
  const version5 = [...version4, "canvas-scroll", "canvas-press"];
  const version6 = [...version5, "external-link"];
  const version7 = [...version6, "layers"];
  const version8 = [...version7, "canvas-pointer"];
  for (const [version, allowed] of [
    [4, version4],
    [5, version5],
    [6, version6],
    [7, version7],
    [8, version8],
    [9, version8],
    [10, version8],
  ] as const) {
    const request = (names: readonly string[]) =>
      wire({ type: "subscribe", requestId: 1, events: names }, version);
    const subscribe = (names: readonly string[]) =>
      validHostMessage(request(names), undefined, version);
    assert.equal(subscribe(allowed), true, `version ${version}`);
    assert.equal(
      validFrameMessage(request(allowed), undefined, version),
      false,
    );
    assert.equal(subscribe([...allowed, "canvas-key"]), false);
    assert.equal(subscribe(["canvas-key", "canvas-key"]), false);
    assert.equal(subscribe(["canvas-key", "other"]), false);
    assert.equal(subscribe(["canvas-pointer", "canvas-pointer"]), false);
    assert.equal(subscribe(["layers"]), version >= 7);
    assert.equal(subscribe(["canvas-pointer"]), version >= 8);
  }
});

test("a scroll-by request takes one bounded distance, from version 9", () => {
  const scroll = (deltaY: unknown) =>
    validHostMessage(wire({ type: "scroll-by", deltaY }));
  for (const deltaY of [-1_000_000, 0, 1_000_000])
    assert.equal(scroll(deltaY), true, String(deltaY));
  for (const deltaY of [-1_000_001, 1_000_001, NaN, Infinity, "1", null])
    assert.equal(scroll(deltaY), false, String(deltaY));
  assert.equal(
    validHostMessage(wire({ type: "scroll-by", deltaY: 1, requestId: 1 })),
    false,
  );
  for (const [version, accepted] of [
    [9, true],
    [8, false],
  ] as const)
    assert.equal(
      validHostMessage(
        wire({ type: "scroll-by", deltaY: 1 }, version),
        undefined,
        version,
      ),
      accepted,
    );
});
