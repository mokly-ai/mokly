import { createHash } from "node:crypto";
import fs from "node:fs";

import { cooperativeYield } from "./cooperative-yield.js";
import { openedVersion } from "./file-states.js";
import type { FileVersion } from "./file-states.js";

const digestBuffer = Buffer.allocUnsafe(64 * 1024);
const INPUT_WORKERS = 4;

/** Only a missing candidate is absence. Permission and other read failures are errors. */
export function missingFile(error: unknown): boolean {
  return failedWith(error, ["ENOENT", "ENOTDIR"]);
}

/**
 * Whether esbuild skips a manifest or a configuration. It also skips a link that leads back
 * to itself. A reuse check must not use this rule, because esbuild can follow a longer chain
 * of links than the operating system.
 */
export function skippedMetadata(error: unknown): boolean {
  return missingFile(error) || failedWith(error, ["ELOOP"]);
}

function failedWith(error: unknown, codes: string[]): boolean {
  return (
    !!error &&
    typeof error === "object" &&
    "code" in error &&
    codes.includes(String(error.code))
  );
}

/**
 * Hash an opened file with a fixed 64 KiB buffer, independent of its length. `states` gets the
 * state of the file before the read.
 */
export async function fileDigest(
  file: string,
  states?: Map<string, string>,
  versions?: Map<string, FileVersion>,
): Promise<string | null> {
  return digestFile(file, digestBuffer, false, states, versions);
}

/** Hash up to `length` bytes of a file from `offset`, or the rest of it without a length. */
export function rangeDigest(
  file: string,
  offset: number,
  length = Infinity,
): string {
  const handle = fs.openSync(
    file,
    fs.constants.O_RDONLY | fs.constants.O_NONBLOCK,
  );
  try {
    const hash = createHash("sha256");
    for (let left = length; left > 0;) {
      const size = Math.min(left, digestBuffer.length);
      const read = fs.readSync(handle, digestBuffer, 0, size, offset);
      if (!read) break;
      hash.update(digestBuffer.subarray(0, read));
      offset += read;
      left -= read;
    }
    return hash.digest("hex");
  } finally {
    fs.closeSync(handle);
  }
}

function firstRead(handle: number, buffer: Buffer): Promise<number> {
  return new Promise((resolve, reject) => {
    fs.read(handle, buffer, 0, buffer.length, null, (error, length) => {
      if (error) reject(error);
      else resolve(length);
    });
  });
}

async function digestFile(
  file: string,
  buffer: Buffer,
  overlapFirstRead: boolean,
  states?: Map<string, string>,
  versions?: Map<string, FileVersion>,
): Promise<string | null> {
  const pause = cooperativeYield();
  if (pause) await pause;
  try {
    const handle = fs.openSync(
      file,
      fs.constants.O_RDONLY | fs.constants.O_NONBLOCK,
    );
    try {
      const stat = fs.fstatSync(handle);
      if (stat.isDirectory()) return null;
      if (!stat.isFile()) throw new Error("not a regular file");
      const version = (states || versions) && openedVersion(handle);
      if (version) {
        states?.set(file, version.state);
        versions?.set(file, version);
      }
      const hash = createHash("sha256");
      let first = overlapFirstRead;
      for (;;) {
        const length = first
          ? await firstRead(handle, buffer)
          : fs.readSync(handle, buffer, 0, buffer.length, null);
        first = false;
        if (!length) break;
        hash.update(buffer.subarray(0, length));
        const pause = cooperativeYield();
        if (pause) await pause;
      }
      return hash.digest("hex");
    } finally {
      fs.closeSync(handle);
    }
  } catch (error) {
    if (missingFile(error)) return null;
    throw error;
  }
}

/** Keep consumed module digests when metadata adds the same file again. */
export async function metadataDigest(
  file: string,
  inputs: Readonly<Record<string, string | null>>,
  bytes?: Uint8Array,
): Promise<string | null> {
  const pause = cooperativeYield();
  if (pause) await pause;
  return (
    inputs[file] ??
    (bytes === undefined
      ? await fileDigest(file)
      : createHash("sha256").update(bytes).digest("hex"))
  );
}

/**
 * Reuse owns four reusable buffers while the first reads wait for the filesystem.
 * The `first` inputs are read before the others, and `failed` names an input that
 * differs. The checks stop at the first difference, so the order changes no result.
 * `states` gets the state of each input before its read.
 */
export async function currentFileInputs(
  inputs: Readonly<Record<string, string | null>>,
  first: Iterable<string> = [],
  failed?: (file: string) => void,
  states?: Map<string, string>,
): Promise<boolean> {
  const leading = new Set([...first].filter((file) => file in inputs));
  const values = [
    ...[...leading].map((file): [string, string | null] => [
      file,
      inputs[file]!,
    ]),
    ...Object.entries(inputs).filter(([file]) => !leading.has(file)),
  ];
  const buffers = Array.from(
    { length: Math.min(INPUT_WORKERS, values.length) },
    () => Buffer.allocUnsafe(digestBuffer.length),
  );
  return everyInput(values, async ([file, expected]) => {
    const buffer = buffers.pop()!;
    try {
      const same = (await digestFile(file, buffer, true, states)) === expected;
      if (!same) failed?.(file);
      return same;
    } finally {
      buffers.push(buffer);
    }
  });
}

/** Four workers bound in-flight checks and share the cooperative yield budget. */
export async function everyInput<T>(
  values: readonly T[],
  check: (value: T) => Promise<boolean>,
): Promise<boolean> {
  let index = 0;
  let matches = true;
  await Promise.all(
    Array.from({ length: Math.min(INPUT_WORKERS, values.length) }, async () => {
      while (matches && index < values.length) {
        const pause = cooperativeYield();
        if (pause) await pause;
        if (!matches || index >= values.length) break;
        const value = values[index++]!;
        try {
          if (!(await check(value))) matches = false;
        } catch {
          matches = false;
        }
      }
    }),
  );
  return matches;
}
