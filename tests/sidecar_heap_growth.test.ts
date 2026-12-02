import assert from "node:assert/strict";
import test from "node:test";

import { configureHeapGrowth } from "../packages/mokly/src/sidecar/heap-growth.js";

type FlagCall = [operation: "probe" | "set", flag: string];

test("only a supported heap growth request changes V8 flags", (context) => {
  const stdout = context.mock.method(process.stdout, "write", () => true);
  const stderr = context.mock.method(process.stderr, "write", () => true);
  const records: FlagCall[][] = [];
  for (const [percent, supported] of [
    [undefined, true],
    ["100", false],
    ["100", true],
  ] as const) {
    const calls: FlagCall[] = [];
    configureHeapGrowth(
      percent,
      (flag) => {
        calls.push(["probe", flag]);
        return supported;
      },
      (flag) => calls.push(["set", flag]),
    );
    records.push(calls);
  }
  assert.deepEqual(records, [
    [],
    [["probe", "--heap-growing-percent=100"]],
    [
      ["probe", "--heap-growing-percent=100"],
      ["set", "--heap-growing-percent=100"],
    ],
  ]);
  assert.equal(stdout.mock.callCount(), 0);
  assert.equal(stderr.mock.callCount(), 0);
});
