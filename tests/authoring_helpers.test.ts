import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import {
  MockLink,
  mockLink,
  reviewMaterialKey,
  ReviewIgnore,
  ReviewIgnoreScope,
} from "@mokly/mokly";
import type { MockLinkProps } from "@mokly/mokly";

import { copyData, encodeProps } from "../packages/mokly/src/authoring/data.js";
import { reviewMaterialKey as viewerMaterialKey } from "../packages/viewer/dist/data/material_key.js";

test("MockLink keeps fragments separate from paths and rendered props", () => {
  assert.throws(() => MockLink({ to: "details#summary", children: "Bad" }), {
    message: "link target must be a complete or relative catalogue path",
  });
  const html = renderToStaticMarkup(
    MockLink({
      to: "details",
      fragment: "summary",
      className: "details-link",
      children: "Details",
    }),
  );
  assert.equal(
    html,
    '<a class="details-link" href="mock:details#summary">Details</a>',
  );
  assert.doesNotMatch(html, /fragment=/);
});

test("authoring helpers reject untyped values before coercion or rendering", () => {
  let coerced = 0;
  const value = {
    [Symbol.toPrimitive]() {
      coerced++;
      return "target";
    },
  };
  assert.throws(
    () => mockLink(value as unknown as string),
    /path or a definition/,
  );
  assert.equal(coerced, 0);
  for (const path of [
    "mock:path",
    "path#anchor",
    "path%23anchor",
    "/absolute",
    "a//b",
  ])
    assert.throws(() => mockLink(path));
  assert.equal(mockLink("../path", "résumé-2"), "mock:../path#résumé-2");
  assert.equal(mockLink("com0"), "mock:com0");
  assert.equal(mockLink("./a/../b"), "mock:./a/../b");
  assert.throws(() => mockLink("mokly-generated/private"));
  assert.throws(
    () =>
      MockLink({
        to: "path",
        asChild: "yes",
        children: createElement("button"),
      } as unknown as MockLinkProps),
    /asChild must be boolean/,
  );
  assert.throws(() => ReviewIgnore({ id: "Bad ID" }), /kebab-case/);
  assert.throws(
    () => ReviewIgnoreScope({ enabled: "no" as unknown as boolean }),
    /boolean/,
  );
});

test("copyData reports exact paths for invalid plain data", () => {
  assert.throws(
    () =>
      copyData({
        "a/b": { "c~d": [1, () => 0] },
      }),
    { message: "/a~1b/c~0d/1: value is not plain data" },
  );

  const getter = {};
  Object.defineProperty(getter, "k/~", {
    enumerable: true,
    get: () => "value",
  });
  assert.throws(() => copyData({ x: [{}, getter] }), {
    message: "/x/1/k~1~0: invalid data property",
  });
  assert.throws(() => copyData({ a: { constructor: 1 } }), {
    message: "/a/constructor: invalid data property",
  });
  const sparse: unknown[] = [];
  sparse[0] = 1;
  sparse[2] = 3;
  assert.throws(() => copyData({ a: sparse }), {
    message: "/a: array must be dense and have no extra properties",
  });

  const symbolExtra = [1];
  Object.defineProperty(symbolExtra, "x", {
    enumerable: true,
    value: Symbol("extra"),
  });
  assert.throws(() => copyData({ a: symbolExtra }), {
    message: "/a/x: value is not plain data",
  });
  const validExtra = [1];
  Object.defineProperty(validExtra, "x", { enumerable: true, value: 2 });
  assert.throws(() => copyData({ a: validExtra }), {
    message: "/a: array must be dense and have no extra properties",
  });

  assert.throws(() => copyData({ a: Array(9999).fill(null) }), {
    message: "/a/9998: data exceeds its bounds",
  });
  assert.doesNotThrow(() => copyData({ a: Array(9998).fill(null) }));

  const cycle: Record<string, unknown> = {};
  cycle.self = cycle;
  assert.throws(() => copyData(cycle), {
    message: "/self: value is not plain data",
  });
  assert.throws(() => copyData(new Date()), {
    message: "/: value is not plain data",
  });
  assert.throws(() => copyData({ a: { [Symbol("s")]: 1, b: 2 } }), {
    message: "/a: value is not plain data",
  });
  assert.throws(() => copyData({ a: [0, Infinity] }), {
    message: "/a/1: value is not plain data",
  });

  let nested: unknown = null;
  for (let index = 0; index < 65; index++) nested = [nested];
  assert.throws(() => copyData(nested), {
    message: `${"/0".repeat(65)}: data exceeds its bounds`,
  });

  const reserved = copyData(JSON.parse('{"__proto__":{"a":1}}'), true);
  assert.ok(reserved && typeof reserved === "object");
  assert.ok(Object.hasOwn(reserved, "__proto__"));
  assert.equal(Object.getPrototypeOf(reserved), Object.prototype);
});

test("copyData rejects sparse arrays without allocating their authored length", () => {
  // Each array holds one element at index 9,999,999, so V8 keeps it in a
  // small dictionary. A copy that allocates the length needs about 80 MB.
  const data = pathToFileURL(
    path.resolve("packages/mokly/dist/authoring/data.js"),
  ).href;
  const result = spawnSync(
    process.execPath,
    [
      "--max-old-space-size=64",
      "--input-type=module",
      "--eval",
      `import { copyData } from ${JSON.stringify(data)};
const inner = [];
inner[9_999_999] = 0;
const items = [];
items[9_999_999] = inner;
try { copyData({ items }); } catch (error) { process.stdout.write(error.message); }`,
    ],
    { encoding: "utf8" },
  );
  assert.deepEqual(
    { status: result.status, signal: result.signal, stdout: result.stdout },
    {
      status: 0,
      signal: null,
      stdout:
        "/items/9999999: array must be dense and have no extra properties",
    },
  );
});

test("material keys match the viewer and retain negative zero and UTF-16 ordering", () => {
  const data = {
    "2": 1,
    "10": -0,
    "\ue000": true,
    "😀": null,
    nested: ["value", {}],
  };
  assert.equal(reviewMaterialKey(data), viewerMaterialKey(data));
  const encoded = encodeProps(data);
  assert.equal(encoded.key, reviewMaterialKey(data));
  assert.deepEqual(encoded.props, {
    "2": ["number", "1"],
    "10": ["number", "-0"],
    "\ue000": ["boolean", true],
    "😀": ["null"],
    nested: [
      "array",
      [
        ["string", "value"],
        ["object", []],
      ],
    ],
  });
  assert.notEqual(
    reviewMaterialKey({ value: -0 }),
    reviewMaterialKey({ value: 0 }),
  );
  for (const invalid of [
    { value: undefined },
    { value: Infinity },
    { value: () => null },
    { value: new Date() },
  ])
    assert.throws(() => reviewMaterialKey(invalid));
  let accessed = false;
  assert.throws(() =>
    reviewMaterialKey({
      get value() {
        accessed = true;
        return "bad";
      },
    }),
  );
  assert.equal(accessed, false);
});
