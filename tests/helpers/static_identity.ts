import assert from "node:assert/strict";
import crypto from "node:crypto";

import type { CatalogueReadModel } from "../../packages/model/dist/index.js";
import {
  familyDetailPath,
  removedEntryDetailPath,
} from "../../packages/viewer/src/catalogue/delivery_paths.js";
import { readCatalogueIndex } from "../../packages/viewer/src/catalogue/index_reader.js";

import { files } from "./static_faults.js";

type Json =
  null | boolean | number | string | Json[] | { [name: string]: Json };
function utf16Compare(left: string, right: string): number {
  const length = Math.min(left.length, right.length);
  for (let index = 0; index < length; index++) {
    const difference = left.charCodeAt(index) - right.charCodeAt(index);
    if (difference) return difference;
  }
  return left.length - right.length;
}
function sorted(value: Json): Json {
  if (Array.isArray(value)) return value.map(sorted);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.keys(value)
        .sort(utf16Compare)
        .map((key) => [key, sorted(value[key]!)]),
    );
  return value;
}
const canonical = (value: Json) => `${JSON.stringify(sorted(value))}\n`;
const digest = (bytes: Uint8Array | string) =>
  crypto.createHash("sha256").update(bytes).digest("hex");
const identity = (pairs: Array<[string, string]>) =>
  digest(canonical(pairs.sort(([a], [b]) => utf16Compare(a, b))));

function detailId(bytes: Buffer, expected: string) {
  const detail = JSON.parse(bytes.toString()) as Record<string, Json>;
  const actual = detail.detailId;
  assert.equal(typeof actual, "string");
  const preimage: Record<string, Json> = {
    ...detail,
    detailId: "0".repeat(64),
  };
  if (Object.hasOwn(detail, "revision")) preimage.revision = 0;
  assert.equal(digest(canonical(preimage)), actual);
  assert.equal(actual, expected);
}

function checkDetailIds(
  inventory: ReadonlyMap<string, Buffer>,
  index: CatalogueReadModel,
  comparisonUrl: string,
) {
  const expected = new Map<string, string>();
  for (const entry of [
    ...index.screens,
    ...index.components,
    ...index.pages,
    ...index.documents,
    ...index.useCases,
  ])
    if ("detailId" in entry)
      expected.set(familyDetailPath(entry.path), entry.detailId);
  for (const { entry } of index.removedEntries)
    expected.set(
      removedEntryDetailPath(comparisonUrl, entry.path),
      entry.detailId,
    );

  for (const [name, bytes] of inventory) {
    const file = name.replaceAll("\\", "/");
    if (
      !file.endsWith(".json") ||
      (!file.startsWith("mokly-viewer/entries/") &&
        !file.startsWith(`${comparisonUrl}entries/`))
    )
      continue;
    const id = expected.get(file);
    assert.ok(id !== undefined, `Unexpected detail file ${file}`);
    detailId(bytes, id);
    expected.delete(file);
  }
  assert.deepEqual([...expected.keys()], [], "Missing detail files");
}

export async function checkIdentity(
  root: string | ReadonlyMap<string, Buffer>,
  comparisonUrl: string,
  deploymentId: string,
) {
  const inventory = typeof root === "string" ? await files(root) : root;
  const prefix = comparisonUrl;
  const generation = prefix.split("/").at(-2)!;
  const comparison: Array<[string, string]> = [];
  const deployment: Array<[string, string]> = [];
  let index: CatalogueReadModel | undefined;
  for (const [name, bytes] of inventory) {
    const file = name.replaceAll("\\", "/");
    if (file.startsWith(prefix)) {
      const relative = file.slice(prefix.length);
      comparison.push([relative, digest(bytes)]);
    }
    if ([".mokly-export-artifact", "mokly-upload.json"].includes(file))
      continue;
    if (file === "mokly-viewer/deployment.json") continue;
    let value = bytes.toString();
    if (file === "mokly-viewer/index.json") {
      index = readCatalogueIndex(JSON.parse(value));
      const document = JSON.parse(value) as Record<string, Json>;
      document.deploymentId = "0".repeat(64);
      value = canonical(document);
      deployment.push([file, digest(value)]);
    } else deployment.push([file, digest(bytes)]);
  }
  assert.ok(comparison.length > 3);
  assert.equal(identity(comparison), generation);
  assert.equal(identity(deployment), deploymentId);
  assert.ok(index);
  checkDetailIds(inventory, index, prefix);
  const changed = comparison.map(([name, hash], position): [string, string] => [
    name,
    position === 0 ? "0".repeat(64) : hash,
  ]);
  assert.notEqual(identity(changed), generation);
}
