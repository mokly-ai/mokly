import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import {
  elementMapPath,
  renderElementMapPath,
} from "../src/catalogue/delivery_paths.js";
import { mapFields } from "../src/catalogue/element_map_json.js";
import { readElementMap } from "../src/catalogue/element_map_reader.js";

import corpus from "./fixtures/element-maps/cases.json" with { type: "json" };

interface CorpusCase {
  readonly name: string;
  readonly rule: string;
  readonly text?: string;
  readonly base64?: string;
  readonly expansion?: { text: string; times: number };
  readonly expectedNumbers?: Readonly<Record<string, number>>;
}

const cases: readonly CorpusCase[] = corpus;
const coreMaps = [
  "catalogue-home.json.txt",
  "catalogue-button-disabled.json.txt",
  "svg-noscript-template.json.txt",
];

function caseBytes(input: CorpusCase): Uint8Array {
  if (input.base64 !== undefined) return Buffer.from(input.base64, "base64");
  const { text, expansion } = input;
  assert.ok(text !== undefined, `${input.name} needs an input`);
  return Buffer.from(
    expansion === undefined
      ? text
      : text.replace("@repeat@", () => expansion.text.repeat(expansion.times)),
  );
}

function pointerValue(value: unknown, pointer: string): unknown {
  for (const segment of pointer.split("/").slice(1)) {
    const key = segment.replaceAll("~1", "/").replaceAll("~0", "~");
    value =
      typeof value === "object" && value !== null
        ? Object.getOwnPropertyDescriptor(value, key)?.value
        : undefined;
  }
  return value;
}

test("the viewer reader gives the recorded result for the shared map corpus and core maps", () => {
  const failures: string[] = [];
  for (const input of cases) {
    const result = readElementMap(caseBytes(input));
    const rule = result.kind === "map" ? "valid" : result.rule;
    if (rule !== input.rule)
      failures.push(`${input.name} expected ${input.rule}, got ${rule}`);
    if (input.expectedNumbers !== undefined && result.kind === "map") {
      for (const [pointer, expected] of Object.entries(input.expectedNumbers)) {
        const decoded = pointerValue(result.map, pointer);
        if (decoded !== expected)
          failures.push(
            `${input.name} at ${pointer} expected ${expected}, got ${String(decoded)}`,
          );
      }
    }
  }
  for (const name of coreMaps) {
    const file = new URL(
      `./fixtures/element-maps/core/${name}`,
      import.meta.url,
    );
    const result = readElementMap(readFileSync(file));
    if (result.kind === "invalid")
      failures.push(`${name} expected valid, got ${result.rule}`);
  }
  assert.deepEqual(failures, []);
});

test("the version and row count take precedence at the same stages as the Rust reader", () => {
  const invalidCases = [
    ['{"count":null,"count":0,"schemaVersion":2}', "version"],
    [
      '{"count":0,"regions":[],"rows":[[0,3,null,null,null,null,null,0]],"schemaVersion":1,"strings":["p"],"tagChecksum":3868978380}',
      "count",
    ],
  ] as const;
  const results = invalidCases.map(([text]) =>
    readElementMap(Buffer.from(text)),
  );
  assert.deepEqual(
    results,
    invalidCases.map(([, rule]) => ({ kind: "invalid", rule })),
  );
});

test("the noncanonical map keeps only fields from the element-map format", () => {
  const input = cases.find(
    ({ name }) => name === "noncanonical-with-unknown-field",
  );
  assert.ok(input);
  const result = readElementMap(caseBytes(input));
  if (result.kind !== "map")
    assert.fail(`expected valid map, got ${result.rule}`);
  assert.deepEqual(
    Object.keys(result.map).sort(),
    Object.keys(mapFields).sort(),
  );
});

test("map addresses use the document key and render id under the artifact root", () => {
  const documentKey = "a".repeat(64);
  const renderId = `0000000000000001-${"b".repeat(64)}`;
  assert.deepEqual(
    [elementMapPath(documentKey), renderElementMapPath(renderId)],
    [
      `mokly-viewer/elements/${documentKey}.json`,
      `mokly-viewer/components/renders/${renderId}/elements.json`,
    ],
  );
});
