import assert from "node:assert/strict";
import test from "node:test";

import { jsonText } from "../packages/mokly/src/sidecar/json.js";

import { legacyJsonText } from "./helpers/sidecar_legacy_json.js";

function generatedValues(): unknown[] {
  let seed = 0x5ca1ab1e;
  const next = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed;
  };
  const keys = [
    "2",
    "10",
    "0",
    "02",
    "z",
    "a",
    "é",
    "中",
    "😀",
    "\ud800",
    "\udfff",
  ];
  const atoms = [
    null,
    undefined,
    true,
    false,
    -0,
    NaN,
    Infinity,
    -Infinity,
    42,
    '"\\\b\t\n\f\r\u0000 é中😀\ud800x\udfff',
    "long-中😀".repeat(4096),
  ];
  const make = (depth: number): unknown => {
    const choice = next();
    if (depth === 0 || choice % 3 === 0) return atoms[choice % atoms.length];
    if (choice % 3 === 1) {
      const values = new Array<unknown>(next() % 7);
      for (let index = 0; index < values.length; index++)
        if (next() % 3) values[index] = make(depth - 1);
      return values;
    }
    const value: Record<string, unknown> = {};
    for (let index = 0, count = next() % 8; index < count; index++)
      value[keys[next() % keys.length]!] = make(depth - 1);
    return value;
  };
  return [
    ...atoms.filter((value) => value !== undefined),
    ...Array.from({ length: 128 }, () => make(4)).filter(
      (value) => value !== undefined,
    ),
  ];
}

function mutationValue(trace: string[]) {
  const value: Record<string, unknown> = {
    get z() {
      trace.push("z");
      delete value.deleted;
      value.added = "too late";
      Object.defineProperty(value, "hidden", { enumerable: false });
      return {
        get nested() {
          trace.push("nested");
          return -0;
        },
      };
    },
    get a() {
      trace.push("a");
      value.replaced = "new";
      return undefined;
    },
    deleted: "gone",
    hidden: "hidden",
    replaced: "old",
  };
  return value;
}

test("sidecar JSON preserves the original encoder for generated and exotic values", () => {
  const iterator: unknown[] = ["ignored"];
  iterator[Symbol.iterator] = function* () {
    yield "iterator";
    yield undefined;
    yield "中";
    return undefined;
  };
  const callable = Object.assign(() => null, { z: -0, a: undefined });
  const inner = new Array<unknown>(2);
  inner[1] = -0;
  const nested = new Array<unknown>(3);
  nested[1] = undefined;
  nested[2] = inner;
  const sparse = new Array<unknown>(3);
  sparse[1] = nested;
  sparse[2] = undefined;
  const values = [
    ...generatedValues(),
    { "2": 2, "10": 10, "\udfff": true, "\ud800": false, "😀": [NaN, -0] },
    sparse,
    iterator,
    { toJSON: () => "ignored", value: -0 },
    new Date("2026-01-01T00:00:00Z"),
    Object("text"),
    Symbol("symbol"),
    123n,
    callable,
  ];
  for (const [index, value] of values.entries())
    assert.equal(jsonText(value), legacyJsonText(value), `value ${index}`);
  const expectedTrace: string[] = [];
  const actualTrace: string[] = [];
  const expected = legacyJsonText(mutationValue(expectedTrace));
  assert.equal(jsonText(mutationValue(actualTrace)), expected);
  assert.deepEqual(actualTrace, expectedTrace);
  assert.deepEqual(actualTrace, ["z", "a", "nested"]);
});

/** An array whose first element getter adds or removes elements. */
function changingArray(trace: string[], change: (array: unknown[]) => void) {
  const array: unknown[] = ["a", "b", "c"];
  Object.defineProperty(array, 0, {
    enumerable: true,
    configurable: true,
    get() {
      trace.push("0");
      change(array);
      return -0;
    },
  });
  return array;
}

/** A proxy of an array that records each trap, in order. */
function recordedProxy(target: unknown[], trace: string[]): unknown[] {
  return new Proxy(target, {
    get(object, key, receiver) {
      trace.push(`get ${String(key)}`);
      return Reflect.get(object, key, receiver) as unknown;
    },
    has(object, key) {
      trace.push(`has ${String(key)}`);
      return Reflect.has(object, key);
    },
    getOwnPropertyDescriptor(object, key) {
      trace.push(`own ${String(key)}`);
      return Reflect.getOwnPropertyDescriptor(object, key);
    },
    getPrototypeOf(object) {
      trace.push("prototype");
      return Reflect.getPrototypeOf(object);
    },
    ownKeys(object) {
      trace.push("keys");
      return Reflect.ownKeys(object);
    },
  });
}

/** Keys in order, whose first getter removes and adds keys. */
function sortedGetters(trace: string[]) {
  const value: Record<string, unknown> = {
    get a() {
      trace.push("a");
      delete value.b;
      value.c = "late";
      return [1, -0];
    },
    b: "removed",
    get d() {
      trace.push("d");
      return undefined;
    },
  };
  return value;
}

/** An array subclass whose prototype gives a reversed iterator. */
class ReversedArray extends Array<unknown> {}
Object.defineProperty(ReversedArray.prototype, Symbol.iterator, {
  value: function* (this: unknown[]) {
    for (let index = this.length - 1; index >= 0; index--) yield this[index];
  },
});

test("sidecar JSON reads arrays, proxies, and getters as the original encoder", () => {
  const cases: {
    name: string;
    make: (trace: string[]) => unknown;
    text: string;
  }[] = [
    {
      name: "an array that grows while it is read",
      make: (trace) => changingArray(trace, (array) => array.push("pushed")),
      text: '[-0,"b","c","pushed"]',
    },
    {
      name: "an array that shrinks while it is read",
      make: (trace) =>
        changingArray(trace, (array) => {
          array.length = 1;
        }),
      text: "[-0]",
    },
    {
      name: "an array proxy",
      make: (trace) => recordedProxy([1, -0, undefined, "中"], trace),
      text: '[1,-0,null,"中"]',
    },
    {
      name: "an array proxy inside an object",
      make: (trace) => ({ list: recordedProxy([[-0]], trace), id: 1 }),
      text: '{"id":1,"list":[[-0]]}',
    },
    {
      name: "an array subclass with its own iterator",
      make: () => ReversedArray.from([1, 2, -0]),
      text: "[-0,2,1]",
    },
    {
      name: "keys in order whose getters change the object",
      make: sortedGetters,
      text: '{"a":[1,-0]}',
    },
    {
      name: "many keys in reverse order",
      make: () =>
        Object.fromEntries(
          Array.from({ length: 40 }, (_, index) => [
            `k${String(39 - index).padStart(2, "0")}`,
            index % 2 ? -0 : [index],
          ]),
        ),
      text: `{${Array.from(
        { length: 40 },
        (_, key) =>
          `"k${String(key).padStart(2, "0")}":${(39 - key) % 2 ? "-0" : `[${39 - key}]`}`,
      ).join(",")}}`,
    },
  ];
  for (const { name, make, text } of cases) {
    const expectedTrace: string[] = [];
    const actualTrace: string[] = [];
    assert.equal(legacyJsonText(make(expectedTrace)), text, `legacy: ${name}`);
    assert.equal(jsonText(make(actualTrace)), text, name);
    assert.deepEqual(actualTrace, expectedTrace, `trace: ${name}`);
  }
});
