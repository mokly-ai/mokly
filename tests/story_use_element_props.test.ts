import assert from "node:assert/strict";
import test from "node:test";

import { createElement, forwardRef, isValidElement, memo } from "react";

import { copyData } from "../packages/mokly/src/authoring/data.js";
import { mirrorStatics } from "../packages/mokly/src/sidecar/story-use-bindings.js";
import { storyUseDataProps } from "../packages/mokly/src/sidecar/story-use-props.js";

const digestText = /^mokly:digest:[a-f0-9]{64}$/u;
const contentRecord = (
  value: unknown,
  declaredName?: (type: object) => string | undefined,
) => storyUseDataProps({ value }, isValidElement, declaredName).value;

test("supplied elements record type names, keys, and nested data props", () => {
  const Panel = forwardRef(function PanelBody() {
    return null;
  });
  const Named = memo(forwardRef<unknown, Record<string, unknown>>(() => null));
  Named.displayName = "Display panel";
  const Mirrored = mirrorStatics(() => null, memo(Panel));
  const value = createElement(Named, {
    key: "saved",
    onClick: () => null,
    missing: undefined,
    children: [
      undefined,
      createElement("b", { title: "Icon", key: "icon" }, "Text"),
      createElement(Mirrored),
    ],
  });
  assert.deepEqual(contentRecord(value), {
    type: "Display panel",
    key: "saved",
    props: {
      children: [
        null,
        { type: "b", key: "icon", props: { title: "Icon", children: "Text" } },
        { type: "PanelBody", key: null, props: {} },
      ],
    },
  });
});

test("supplied elements fall back to private declarations and keep runtime names", () => {
  const Anonymous = forwardRef(() => null);
  const Mirrored = mirrorStatics(() => null, Anonymous);
  const Other = memo(() => null);
  const Default = Object.defineProperty(() => null, "name", {
    value: "default",
  });
  const Named = memo(function ProductName() {
    return null;
  });
  const Displayed = memo(() => null);
  Displayed.displayName = "Product display name";
  const declarations = new Map<object, string>([
    [Mirrored, "Factory"],
    [Other, "Other"],
    [Default, "views/default.tsx"],
    [Named, "views/named.tsx"],
    [Displayed, "LocalDisplay"],
  ]);
  const declaredName = (type: object) => declarations.get(type);
  for (const [type, name] of [
    [Mirrored, "Factory"],
    [Default, "views/default.tsx"],
    [Named, "ProductName"],
    [Displayed, "Product display name"],
  ] as const)
    assert.deepEqual(contentRecord(createElement(type), declaredName), {
      type: name,
      key: null,
      props: {},
    });
  assert.notEqual(
    contentRecord(new Set([createElement(Mirrored)]), declaredName),
    contentRecord(new Set([createElement(Other)]), declaredName),
  );
});

test("supplied elements retain canonical data in opaque and bounded prop values", () => {
  class Holder {
    constructor(readonly child: unknown) {}
  }
  const make = (text: string) => {
    const child = createElement("i", { title: text });
    const cycle: Record<string, unknown> = { child };
    cycle.self = cycle;
    let deep: unknown = child;
    for (let depth = 0; depth < 100; depth++) deep = { value: deep };
    const wide: unknown[] = [];
    wide.length = 10_001;
    wide[0] = child;
    return createElement("button", {
      data: [new Date("2026-11-30T12:00:00Z"), NaN, Infinity, -Infinity, 4n],
      invalidDate: new Date(NaN),
      reserved: { constructor: child },
      classValue: new Holder(child),
      map: new Map([[child, child]]),
      set: new Set([child]),
      cycle,
      deep,
      wide,
    });
  };
  const value = contentRecord(make("Before"));
  assert.ok(value && typeof value === "object" && "props" in value);
  const props = value.props;
  assert.ok(props && typeof props === "object" && "data" in props);
  assert.doesNotThrow(() => copyData(value));
  assert.deepEqual(props.data, [
    "2026-11-30T12:00:00.000Z",
    "mokly:number:NaN",
    "mokly:number:Infinity",
    "mokly:number:-Infinity",
    "mokly:bigint:4",
  ]);
  const changed = contentRecord(make("After"));
  assert.ok(changed && typeof changed === "object" && "props" in changed);
  assert.match(
    String(Object.getOwnPropertyDescriptor(props, "invalidDate")?.value),
    digestText,
  );
  for (const name of [
    "reserved",
    "classValue",
    "map",
    "set",
    "cycle",
    "deep",
    "wide",
  ]) {
    const before = Object.getOwnPropertyDescriptor(props, name)?.value;
    assert.match(String(before), digestText, name);
    assert.notEqual(
      before,
      Object.getOwnPropertyDescriptor(changed.props, name)?.value,
      name,
    );
  }
  assert.deepEqual(value, contentRecord(make("Before")));
});
