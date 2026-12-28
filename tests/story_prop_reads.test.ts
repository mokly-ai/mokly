import assert from "node:assert/strict";
import test from "node:test";

import { readProps } from "../packages/mokly/src/sidecar/story-prop-reads.js";

test("a copy of props reads each prop once and gives its error at each read", () => {
  const symbol = Symbol("prop");
  const failure = new Error("Author error");
  const reads: string[] = [];
  const props = Object.defineProperty(
    {
      get label() {
        reads.push("label");
        return `label-${reads.length}`;
      },
      get title(): string {
        reads.push("title");
        throw failure;
      },
      [symbol]: "value",
    },
    "hidden",
    { get: () => reads.push("hidden") },
  );
  const copy = readProps(props);
  const thrown = (error: unknown) => error === failure;

  assert.deepEqual(reads, ["label", "title"]);
  assert.deepEqual(Reflect.ownKeys(copy), ["label", "title", symbol]);
  assert.equal(copy.label, "label-1");
  assert.equal(copy.label, "label-1");
  assert.throws(() => copy.title, thrown);
  assert.throws(() => readProps(copy).title, thrown);
  assert.deepEqual(reads, ["label", "title"]);
});

test("a proxy that rejects the read of its keys gives its error to each reader", () => {
  const failure = new Error("Author error");
  const copy = readProps(
    new Proxy(
      {},
      {
        ownKeys() {
          throw failure;
        },
      },
    ),
  );
  assert.throws(
    () => ({ ...copy }),
    (error) => error === failure,
  );
});
