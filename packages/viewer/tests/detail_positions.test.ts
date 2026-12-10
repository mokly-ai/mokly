import assert from "node:assert/strict";
import { test } from "node:test";

import type { EntryDetailV5 } from "@mokly/model";

import { DetailPositionError } from "../src/catalogue/detail_positions.js";
import {
  decodeEntryDetail,
  readEntryDetail,
} from "../src/catalogue/detail_reader.js";

import { cardFamily } from "./detail_family_fixture.js";
import { detailFile } from "./detail_file_fixture.js";

/** A position past the end of each table of the family. */
const MISSING = 1_000_000;

/** The path of the child `key` of the value at `path`. */
function childPath(path: string, key: string | number): string {
  if (typeof key === "number") return `${path}[${key}]`;
  return path === "" ? key : `${path}.${key}`;
}

/** The path of each number under `value`, outside each `props` value. */
function numberPaths(value: unknown, path: string): string[] {
  if (typeof value === "number") return [path];
  if (Array.isArray(value))
    return value.flatMap((item: unknown, at) =>
      numberPaths(item, childPath(path, at)),
    );
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([key, item]) =>
    key === "props" ? [] : numberPaths(item, childPath(path, key)),
  );
}

/**
 * The path of each position of a written file: each number of its record
 * table outside `props`, and each number in the usage of a ready view.
 */
function positionPaths(file: EntryDetailV5): string[] {
  return [
    ...numberPaths(file.records, "records"),
    ...file.entries.flatMap(({ views }, member) =>
      views.flatMap(({ usage }, at) =>
        usage.status === "ready"
          ? numberPaths(usage, `entries[${member}].views[${at}].usage`)
          : [],
      ),
    ),
  ];
}

/** A copy of `value` whose number at the path `target` is `number`. */
function withNumberAt(
  value: unknown,
  path: string,
  target: string,
  number: number,
): unknown {
  if (path === target) return number;
  if (Array.isArray(value))
    return value.map((item: unknown, at) =>
      withNumberAt(item, childPath(path, at), target, number),
    );
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      withNumberAt(item, childPath(path, key), target, number),
    ]),
  );
}

test("each of the ten position fields throws a position error for a position outside its table", () => {
  const [parent, ...variants] = cardFamily();
  const file = detailFile(parent!, variants);

  const fields = new Set<string>();
  for (const path of positionPaths(file)) {
    const copy = readEntryDetail(withNumberAt(file, "", path, MISSING));
    assert.throws(
      () => decodeEntryDetail(copy),
      (error) => {
        assert.ok(
          error instanceof DetailPositionError,
          `${path}: ${String(error)}`,
        );
        assert.equal(
          error.message,
          "Missing detail record at position 1000000",
          path,
        );
        return true;
      },
      path,
    );
    fields.add(path.replaceAll(/\[\d+\]/g, "[]"));
  }

  assert.deepStrictEqual([...fields].sort(), [
    "entries[].views[].usage.instances[]",
    "entries[].views[].usage.ranges[]",
    "entries[].views[].usage.slots[]",
    "records.instances[].owner.instance",
    "records.instances[].slot",
    "records.ranges[].target.instance",
    "records.ranges[].target.slot",
    "records.slots[].instance",
    "records.slots[].owner.instance",
    "records.slots[].sourceSlot",
  ]);
});
