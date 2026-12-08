import assert from "node:assert/strict";
import path from "node:path";

import { files } from "./static_faults.js";
import { command } from "./static_publication.js";

/**
 * The first file that a build of the recovery fixture writes to its stage: the
 * page of the first view of its view pass, in route order.
 */
export const firstStageFile =
  "stage/static/mokly-generated/home/index.desktop.html";

export function exportCategory(stderr: string) {
  assert.deepEqual(
    stderr.match(/\[mokly\/[^\]]+\]/gu),
    ["[mokly/export-invalid]"],
    stderr,
  );
}

export function causes(stderr: string, primary: string, cleanup: string) {
  assert.ok(
    stderr.includes(primary),
    `Missing primary cause ${primary}:\n${stderr}`,
  );
  assert.ok(
    stderr.includes(cleanup),
    `Missing cleanup cause ${cleanup}:\n${stderr}`,
  );
  assert.ok(stderr.indexOf(primary) < stderr.indexOf(cleanup), stderr);
}

export function unsafe(path: string) {
  return `Unexpected or unsafe output entry at ${path}.`;
}

export function recoveryPath(
  root: string,
  output: string,
  verb: "build" | "publish",
) {
  return verb === "build" ? path.relative(root, output) : output;
}

export function normalized(
  stderr: string,
  root: string,
  output: string,
  verb: "build" | "publish",
) {
  return (
    verb === "publish"
      ? stderr.replaceAll(path.dirname(output), "{private}")
      : stderr
  )
    .replaceAll(root, "{root}")
    .split(path.sep)
    .join("/");
}

/** The bytes that a plain build of the root's committed sources installs. */
export async function builtBytes(root: string) {
  const built = await command(root, "build", [
    "--no-changes",
    "--out=.context/expected",
  ]).result;
  assert.equal(built.code, 0, built.stderr);
  return files(path.join(root, ".context/expected"));
}

export async function installedBytes(
  expected: Map<string, Buffer>,
  output: string,
  verb: "build" | "publish",
) {
  const actual = await files(output);
  if (verb === "publish") {
    assert.ok(actual.delete("mokly-upload.json"));
    const marker = ".mokly-export-artifact";
    const inventory = JSON.parse(actual.get(marker)!.toString()) as {
      schemaVersion: number;
      files: Array<{ path: string; sha256: string; size: number }>;
    };
    assert.equal(
      inventory.files.filter(({ path }) => path === "mokly-upload.json").length,
      1,
    );
    inventory.files = inventory.files.filter(
      ({ path }) => path !== "mokly-upload.json",
    );
    assert.deepEqual(inventory, JSON.parse(expected.get(marker)!.toString()));
    actual.set(marker, expected.get(marker)!);
  }
  assert.deepEqual(actual, expected);
}
